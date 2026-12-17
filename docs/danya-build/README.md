# THE DANYA VOICE BUILD — rules and state (read this first after any context reset)

> **The plan is the section right below ("THE PLAN — READ THIS FIRST"). `docs/danya-build/PLAN.md` is the older outline and is history where it differs.**

## 🔒🔒 THE PLAN — READ THIS FIRST (David, locked 2026-12-15: "Your plan is the plan that started this entire project.")

This is the plan. Every older "plan", "next" and "to do" section below is history; where one disagrees with this, this wins.

**The goal.** A coach that teaches like him. On one of his games it says, move for move and idea for idea, what he says, in our own words, with his whole reason. Never his sentences.

**The method: mirror one video at a time.**
1. **Map it, 100%.** Every idea he states is tied to the exact board it is about (the game board, or the line he is looking at), checked against the video and replayed by code. A game that is not 100% mapped is not mirrored.
2. **Go move by move.** For each move, take his ideas on that move. For each idea, find the sentence our computers produce on that same board that carries the whole idea WITH the why.
3. **Mark each idea** whole / fact without the why / missing / set aside (his history, remarks about people, the clock).
4. **Fix at the source** every idea that is not whole: the computer that should say it, by root cause, never a special case for one board. A sentence that is false or junk is fixed the same way.
5. **Only his ideas speak.** On a mirrored video every other sentence is silent. All old talking rules are off; the computers still run, because they compute what he would say.
6. **Nothing counts as done until the video mirrors.** The coordinator reads and judges every line, then sends David the sheet when it is as good as it can get.

**The road.**
1. Mirror the locked video, **-FRuDd_oXz4**. Nothing else counts until it is done.
2. Mirror the rest of the 37 training videos the same way. That is the baseline.
3. Rebuild the talking rules from the mirrors (what he says, when, in what order, which lines he explores), then train on the rest of his videos (about 320 tagged).
4. Test on the held-out videos (KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek), which are never built or fitted on.
5. The human lines (remarks that make the coach sound like a person) are a pool, 1–2 a game; timing need not match his.

**Where the engine does not bear out his claim, his idea is STILL SAID — with the correct statement (David 2026-12-15: "We have the benefit of always being right. Danya does not." → "I will want the ideas said, just with correct statements.").** The coach talks about the same move or line he talks about and says what is true of it ("…f5 is a mistake: the answer is Ng5", where he gives a different refutation; "f4 can be played: after …exf4 gxf4 …f5 the game stays level", where he calls it a flaw). In the mirror such an idea is `corrected` once a true sentence about his exact subject exists, and it stays on the to-fix list until then. It is never dropped. Every chess verdict is engine-checked before it is marked.

**The key can come from every video but the held-out ones (David 2026-12-15: "The key can also get built from all of the videos minus the few withheld if we need a larger data set").** If the 37 mirrors are too few to fit the talking rules, more of his videos are mirrored and added to the key. The held-out videos are never used.

**The sentence standard, and the composer keeps it (David 2026-12-15, on the mirror sentences: "Make sure the composer speaks like the examples you just showed me. They are good sentences!").** A coach sentence names the move or piece, says what it does, and gives the reason in the same breath, with the squares: "c5 is held for now: their pawns on b6 and d6 cover it and no pawn of yours can back the push. So your break is on the other wing: f4, against their pawn on e5." / "Bxf5 trades pieces while you're ahead. The catch: taking back brings their rook from f8 to f5, much closer to your king." The composer speaks the computers' sentences as they are written: it orders and joins them, and never trims the reason off, rewords them into something vaguer, or splits the fact from its why. The playback of a mirrored video is checked for this line by line.

**Where the work lives (branch danya-build-r1, folder audit-reports/mirror/):** `map-<video>.json` (the map), `walk-<video>.jsonl` (every sentence the coach computes on every move, from the real Review walk), `mirror-<video>.json` (the verdict per idea, with the sentence that carries it).

**A claim that something fails needs the engine, and the whole line (found on the locked video, 2026-12-15).** Three sentences came out false the day the builders' work was first recorded, all one disease: a computer judged by a part and spoke about the whole. "Your attack has no way in" (checks only, one move before the student's forced mate); "Nxe5 wins nothing" (the first two moves of a line the engine rates best); "the engine prefers Rfb1" (a depth-12 read of a sharp line, where depth 18 has Rfc1 and he is right). The rules: a sentence that says an attack, a try or a plan FAILS is said only where the engine's score agrees, and never with no engine read; a material claim about a line holds to the line's end; and the boards inside his sharp lines are read deep (depth 20 for the top lines, 18 for the every-move read — `scripts/danya-gold/deep-reads.py`, `TRY_DEPTH=18 extra-reads.py tries`). The coordinator reads every new sentence on its own board before it counts.

**A gate for main: the lesson-voice tests (found 2026-12-15, David: "Do the 11 lessons need to be fixed? If yes plz take care of that").** `src/services/moveThoughtFacts.test.ts` passes 46 of 46 on main and fails 11 on the build branch (and more old failures sit in pictureLedger, verdictTurnGrade, groundedAnswer, planIdeas.sequence, and 20 in thoughtComposer.test.ts — the last from the 12-09 'only his ideas' handover, found 2026-12-15). One cause: the lesson is handed everything the new computers compute, because the bar ships at 0, so the locked lead of a move is pushed out or said twice. Raising the old bar to its fitted 0.23 makes it worse (13 fail): that score cannot tell his ideas from the rest. The fix is the talking rules rebuilt from the keys (the road, step 3). No test is edited to pass, no switch is added to hide it, and the branch does not go to main until all of them pass.

**Ranking ideas from outside, held for the fit (David 2026-12-15 3:16 PM: "I'm also ok with holding off on these and seeing how we do with our current plan").** His brother's search ranking (two ranked lists merged by Reciprocal Rank Fusion, then a cross-encoder reranker) was looked at. Held until the talking rules are fitted (road, step 3). What to do then: rank each board's facts by engine swing, gap to the top move, novelty and phase, fuse them with RRF, and use that as the NO-TRAINING BASELINE the fitted decider (sparse logistic per idea type) and composer (pairwise ranking) must beat on held-out whole videos (precision/recall at k, NDCG with whole=2 part=1, Kendall's tau for order, and whether we lead with his lead). No reranker inside the coach: a model would be choosing content and cannot see the board. A reranker is allowed only offline, as a grader's aid for matching our sentences to his ideas.

**THE MEASUREMENT (David 2026-12-15 3:32 PM: "If some items are opinion or non chess/board verifiable then I don't want them counted in the overall percentage. Of the ideas that should be said, how many do we say. That is the measurement. I want as close to 100% as possible, then we move on to video number 2").** The percentage is: ideas said (whole, or corrected with a true statement) over ideas that SHOULD be said. An idea is taken out of the count only when it is opinion or cannot be checked on a chess board: his feelings, his habits as a player, remarks about other players, study advice with no board fact, what-ifs about a different position, labels ("a model case"). Each one taken out is marked `set-aside` in the key with `NOT COUNTED` and the reason, so the list can be read and challenged. A board idea the engine disagrees with is NOT taken out: it is said correctly and counts. A hard idea is NOT taken out. The next video starts only when the locked one is as close to 100% as it can get.

**THE MIRROR KEY IS THE DECIDER ON A MIRRORED VIDEO (David 2026-12-15 5:52–5:59 PM: "I don't want anything extra. If Danya didn't say the idea then we don't. If he does, then we do, with some exceptions. But I want a mirror." → "use that to adjust the decider. Only the ideas he said get spoken by our coach").** `src/services/mirrorKey.ts`: with a key loaded (`DANYA_MIRROR_KEY=<entries json>`, made by `scripts/danya-gold/mirror-key-entries.py <video> <out>` from the judged key), the composer hands the voice ONLY the keyed sentences (said whole, corrected, or without the why), in his order (the second he says each), and holds everything else as not-his-idea. With no key (the app, every user's game) nothing changes. The key is also the training label for the fit (the road, step 3): per board, which computed facts are his and in what order. A mirrored video is checked with the key on: his ideas said, extras = 0 (the exceptions are the human lines, 1–2 a game), arrows and highlights on every named move and square. The coordinator compares his words to ours himself, move by move; his transcript is never pasted into a sheet (copyright) — the sheet gives a tap-to-play time for each idea.

**THE WHY, BY SURFACE (David 2026-12-17 8:45 AM CT: "i agree with the why teaching question").** Review gives the why on every one of the student's moves. Learn gives the move's why where the move matters (a decision, a mistake, a threat or its answer, a plan step); an obvious move (recapture, book move already explained, forced) gets none. Every point the coach does speak carries its why. Any move's why is computed and answered when asked. Research behind it: PLAN-DECIDER.md §11.

**THE DECIDER IS SCORED ON HIS STYLE, NOT HIS SENTENCE (David 2026-12-16 11:09 PM).** Measure: his amount per board by phase (1.7 / 2.4 / 1.2 from the 37 gold games), his mix of idea kinds (gold-37), relevance (said only when its computer is live), every real mistake addressed, nothing false. The mix needs each computer to DECLARE the kind of teaching its sentence is (required field), checked against the hand keys first. Plan and numbers: PLAN-DECIDER.md §10–12. No paid API without David's yes.

**A new computer when changing one would break something (David 2026-12-16 5:20 PM CT: "Remember to add a computer where needed if modifying one would break something").** If bending an existing computer to make a new row speak would cost anything it already says right (a regression on a finished video, a false sentence, a lost idea), build a new computer for the new case and leave the old one alone. Same kind of fact and nothing breaks: improve the old one. Never glue a second idea into an old sentence. Also in docs/builder-rules.md on the build branch.

**The walks read what the app reads (David 2026-12-16 5:57 PM CT: "Do it").** Learn is measured on depth-14 reads (COACH_TURN_DEPTH), Review on depth-16 reads (REVIEW_READ_DEPTH) plus the depth-20 cost read only on moves that cost a pawn or more (COST_REASON_DEPTH). The old benches were mostly depth 12, with some boards deepened to 18/20 for BOTH surfaces, which flattered Learn on those boards. A fix that is only true at depth 20 is not a Learn fix. Bench files: reads-learn / reads-review / reads-cost (+ try-reads-learn / try-reads-review), switched on with DANYA_SURFACE_READS=1. The re-score at the app's depths is done ONCE, at the final run (David 2026-12-16 9:25 PM CT: "Save that for the final run also"); session 8's reads (branch danya-depth) are kept for it.

**OPEN — LEARN'S ENGINE DEPTH NEEDS PROPER ADDRESSING. NO QUICK FIXES; RESEARCH AND PLANNING FIRST (David 2026-12-16 6:12 PM CT: "I think if we are looking ahead enough we can use 16 or 18. Write this down as something that needs proper addressing. No quick fixes. Research and planning is required").** Learn reads at depth 14 (COACH_TURN_DEPTH), Review at 16 plus a depth-20 read on costly moves. Known: on 337 of his costly moves the reason is found 73% at d16 and 80% at d22, and 13% of what d14 calls costly is not at d22 — so Learn is wrong about ~1 in 8 costly-move calls. David's direction: if the engine LOOKS AHEAD far enough (reads started before the student moves, e.g. on the opponent's turn and while the coach is speaking), Learn can run at 16 or 18 without the student waiting. Ties to the parked speak-first / deepen-while-talking design. Before anything is built: (1) the measurement — session 9's depth-fit (audit-reports/mirror/depth-fit.md: the depth at which the engine agrees with his checkable claims, share right at 14/16/18/20); (2) phone timing — how long d16/d18 take on a real iPhone, per move, with the engine pool; (3) how much look-ahead time a turn really has (opponent's move, the coach talking, the student thinking) and what to do when the student moves first; (4) a written plan with David before any code. Not to be patched by raising a constant.

**THE COACH NEVER SAYS AN OPINION (David 2026-12-16 7:41 PM CT: "I care about the fact that we are adding or matching his opinions. Get those out of my app").** Opinions (taste, character, risk, style, human practicality, difficulty to play or calculate, maxims with no board content, feelings, live impressions) are never spoken by the coach and never matched in a key, even when Danya says them. A sentence keeps only its checkable half ("…Nxd4 is just as good and the pawn is still there next move", never "keeps it simple, nothing to work out"). The test is docs/danya-build/OPINION-TEST.md. Builder 28 removes the existing opinion wording from the renderer and the keys.

**NEXT VOICE STEP, after the six videos wrap: FLOW JOINS IN THE COMPOSER (David 2026-12-16 1:28 PM "I think we can get the composer to add the flow"; 8:55 PM "I'll defer to you").** Not part of the parked mistake ladder; it is the voice. Each fact already knows its relation to the one before (cause → result, contrast, next step of a plan); code picks the joining word from that relation ("so", "but", "which means", "and then"), rotated, at the front of the NEXT sentence — never gluing two ideas into one sentence. No language model. The judge does not score flow, so it is checked by reading before/after turns from the mirrored videos with David.

**HISTORY GOES UNLESS IT TEACHES (David 2026-12-17 10:34 AM CT: "it sounds like we do not need most of those narrations. the history can go unless it teaches something useful").** His history rows (who played it, when, famous games, the line's past), game statistics and mindset rows are set aside from the mirror count and get no computers, UNLESS the row carries a board-checkable lesson (a plan, a pattern, a move-order point, why a move works or fails); then only that lesson counts. Mindset lines stay in the human-line pool (1–2 a game), not the count. EXCEPT the habits David picks (10:36 AM, video 6: #349 #209 #380 #140 #193 #381 #94 kept and counted; #379 false, #185 about him): a picked habit is said, fixed wording, tied to the board check that makes it true there.

**OPINION RIDES WITH ITS REASON (David 2026-12-17 9:57 AM CT: "i want to have some opinion in my app! i regret removing as much as we did.").** This REPLACES the narrower 12-16 9:18 PM line. An opinion, metaphor or maxim may be said when it rides beside its checkable reason ("keeps it simple: …Nxd4 is just as good and the pawn is still there next move"; "takes the open e-file, a highway into their position"), never instead of the reason and never false on the board. Builder 28's 52 removals are restored that way (inventory: audit-reports/mirror/opinion-wording-inventory.md). Opinion ideas still do not count in the mirror percentage. His practical/opinion talk is part of his mix (practical ~6% of his ideas in the 37 gold games), so this also brings the coach closer to his style.

**WHERE THE OPINION LINE SITS (David 2026-12-16 9:17 PM CT: "stop the opinion sweep. I want to sound a little like a human" → 9:18 "Agreed").** An opinion is out when it poses as a board claim or is given as the REASON for a move ("…O-O keeps it simple, nothing to work out"). A light human touch is in ("nice", "that's annoying for them", an occasional "trust yourself"), about 1–2 a game, never in place of the why. Builder 28's removals (spoken as reasons on videos 1–3) stay; builder 29's wider sweep is dropped (branch danya-build29, not merged). The composer gets a small set of human lines when the flow joins are built.

**AT THE FINAL RUN: MOVE-TO-NARRATION TIME (David 2026-12-16 9:22 PM CT "I also want the length of time it takes from move to narration" → 9:23 "Once the final run is taking place. Not now").** Measure it during the final run, not before: `scripts/audit-learn-replay.mjs` through the hand driver against the branch build, with David's data drop and `HAND_CPU=4` (phone-like CPU). Report per turn the reply time and the time to the first spoken word, mean and slowest, on Learn. A real iPhone stays the true answer. ALSO the iOS Simulator on David's Mac (David 2026-12-16 9:27/9:30 PM: "Can you use the app simulator for the final run?" → "good"): reachable through the desktop app (Desktop Commander); Xcode + iPhone 17 simulators present. Build from a SEPARATE worktree of the build branch beside ~/Developer/chess-academy-pro (his folder is on main with uncommitted changes — never touch it). The simulator proves the real iOS web view, engine build and voice path; its timing is Mac-fast, so timing comes from the HAND_CPU=4 browser run.

**Is it getting easier? Tracked per video (David 2026-12-15 6:15 PM: "We will decide that as we go. My hope is that each video gets quicker and easier and that pieces start falling into place on their own … I don't expect that to start happening until at least after video 5 if not a bit later. I want to be updated on this as we progress.").** When the fit first runs is decided as we go. For every mirrored video, record in `audit-reports/mirror/progress-by-video.json` and report to David: (1) FIRST-PASS RECALL — of its countable ideas, how many are already said whole on the first recording, before any building for it; (2) how many new computers or extensions it needed; (3) hours from map to done. Rising first-pass recall and falling build counts are the sign the pieces are falling into place. Video 1 (-FRuDd_oXz4) is the baseline: about 40% at the first sheet, 97.5% after building.

**Close the known open items before any final pass (David 2026-12-15 5:04 PM and 6:04 PM).** A full recording is a check of finished work, never a way to find out what is still open. While anything is known to be missing, build it; record only the boards a fix touches.

**Saving usage (David 2026-12-15: "If we have any cached data that we can use, let's use it").** The recorded walk is the cache: judge from it, and after a fix re-record only the moves the fix touches (`walk-dump.ts <video> <out> <plies>`), never the whole game. Engine reads are made once and stored in the bench folder. A long job is run inside a working turn; a job left running when the turn ends is killed.

## 🔴 THE PROGRESS DASHBOARD — every session updates it (David 2026-12-08)
Page: https://claude.ai/artifact/Uis9YjmYux8EFLKnqZiyDe (slug `e07f248e-a739-456f-ab0a-4714a3ec1465`).
David reads this, not the chat. Update it the moment a section finishes:
- The data is the JSON inside `<script id="data">`. Change it with the artifact tool's
  `edit_version` (get the live version with `get_artifact` first; on a conflict, re-read
  and retry). Never republish the whole page from an old copy.
- Always set `updated` (Central time) and your own `now` row (who / task / state:
  running | waiting | queued | done). Move finished items from `next` to `done`.
- Board session: only its `now` row, the `gold` rows (check, spot, play, review, gold)
  and the Phase 1 / Phase 5 items. Lead session: everything else (computers, phases 2–4,
  next/done for the loop). Tick nothing without its number.

## 🔴 THE BUILD STANDARD — RESTART FROM HERE IF USAGE RUNS OUT (David 2026-12-08)
If a session dies or usage resets, a new lead reads THIS section, PLAN.md, then the
dashboard, and picks up the loop where the dashboard's `now` rows say. Nothing in chat counts.

**Success:** play out all 40 videos move by move and the app generates his ideas at each
move. Bars: boards 99.6% (his play + review boards; database sample games excluded);
computers and composer 95%. Only then does training start.

**The loop (5 games at a time, always one step ahead):**
1. Board session turns 5 games gold (picker reader + real chess.com game; unreadable
   boards read BY EYE from screenshots; his on-screen arrows read by `read-arrows.py`).
   Gold: `data/danya-gold-r1/<v>.json` (games 1–5: 853 ideas, 0 held out).
2. Benchmark the 5 on the current computers (BENCH_GOLD / BENCH_OUT, under flock).
3. ONE gap judge reads every gap once, then is switched off. BEFORE the list goes out,
   each gap gets an OWNER (existing computer file:function to strengthen) — duplicates
   are folded, not rebuilt. The double check after merging still runs.
4. Builders (max 3) ONLY build, owner bucket by owner bucket, straight through — no
   stop/restart (stopping costs more usage). Each on its own branch/worktree
   (danya-build-b1/b2/b3), resumed, not respawned.
5. Rerun ONLY when every builder's list is done, every held-out board is read, and the
   duplicates are folded. Merge ALL builders into danya-build-r1 at once — no checks between builders — then one typecheck (it must compile to run), rerun,
   then the checker (recall, precision, arrows vs his).
6. Rerun until one replay shows 100%; then the next 5. Games 6–10 must be gold and
   benchmarked by the time the rerun of 1–5 ends. The number of new computers per game
   should fall game by game — report it each round.
7. Composer chain (danya-build-comp1): 77 types in `danya-types.json`, exemptions
   removed; precision ~9% held out because types need CONDITIONS (stakes, about the
   move, novelty). Refit after the rerun.

**HELD-OUT VIDEOS (David 2026-12-08: "set aside those videos now"):** `docs/danya-build/held-out.json` —
8 videos no builder, gap judge, composer fit, test or fixture may ever read. They exist only to
measure: does the app say his ideas on games it was never built on. For the ~400: 20% held out by
the same hash, chosen before any build. Gate to add: a test failing on any held-out id in src/ or
scripts/danya-gold/ outside the measure.

**When a computer fires — the three rules, sharpened on his 853 gold ideas (David 2026-12-08):**
Measured, not guessed: only 33% of his ideas name the move just played; 32% are about a
TRY (the move in front of him, not the one played); 11% are general (principles, habits,
practical). So the rules are per family, never one blanket rule:
1. ABOUT — the move just played OR the decision in front of the mover (a try he'd consider).
   why-not is 92% tries, tactic-found 54% tries: a try counts as "about the move".
2. STAKES, by family:
   - Tactical (tactic, threat made/answered, why-not, evaluation, decision weight, trade):
     a real eval or material swing, or a forcing consequence on that board.
   - Positional (plan, move purpose, piece-square, weakness, king safety, pawn break):
     the fact is NEW on this board — the last move created, changed or exposed it — not an eval swing.
     (plan is 63% about the board as it stands, so it may speak on a quiet move if the structure just changed.)
   - Framing (opening name, history, principle, habit, practical, clock): an EVENT trigger —
     book position / leaving book, phase change, clock threshold, a recurring mistake —
     at most once a game per claim.
   - Tries and choices (why-not, decision weight, "several moves are fine"): the stake is the
     DECISION, not a swing. A try speaks when it is a real candidate here (engine top moves,
     the tempting capture/check, the natural move at the student's level, a move he or they
     played before) — whether it fails by a lot, by a little, or is just as good. Equal
     options are a decision ("…d6, …e5, …d5 all fine") and are never cut for a flat eval.
   - Tries are the NOISIEST family, so the cap is on the DECIDER, never a silent computer:
     measured on the 350 gold boards, he discusses tries on 178 (51%), and on those usually
     ONE (113 boards one, 45 two, 20 three or more). Every try fact carries WHY it is a
     candidate (tempting capture/check that fails · close alternative · natural move at
     the level · played before · equal option). The decider ranks tries by that reason and
     says the top one, a second only when it is close in value; the count per board is fitted
     on his data in the refit.
3. NEW — not the same claim said in the last few moves (all families).
**Each computer declares its OWN constraint (David 2026-12-08: "maybe certain computers get
certain constraints"):** one table, `FIRING` in `src/services/danyaFiring.ts`, a `Record` over
every computer id → { family: tactical | positional | framing | decision | try, constraint:
the exact condition it fires on (e.g. clock: once a game at a threshold; pinLine: the pin
bites; choice: candidates differ in kind; breakthrough: once a game) }. A computer with no row
does not compile. The family rule is the default; the constraint narrows it.

**The rules are checked AT BUILD TIME, on his own board (David 2026-12-08):** every computer
built or tightened for an idea of his must FIRE, under the firing rules, on that idea's own
gold board, saying his idea. A row per idea in `scripts/danya-gold/fires-<builder>.json`
({video, idea #, fen, computer, claim}) is read by one test, `danyaGoldFires.test.ts`, which
fails on any row that does not fire. If it does not fire, decide WHICH is wrong before
changing anything: the computer (it misses a true fact) or the rule (the rule is too tight
for a kind of idea he says). A rule change must hold for the whole family, never a special
case for one board; one failing board is a computer fix, the same miss on several boards of
one family is a rule fix. Both directions are reported each round: his boards fired (must be
100%) and the bench fire rate (noise).
Technically true is not enough. Each builder reports fire rates on the 3,702 bench boards
before/after; the composer refit (after the rerun) uses the same three per family.

**THE WORDS DECIDE THE BOARD — root cause of 475#184 (David 2026-12-08):** the board check verified only that the SCREEN was read right. In review he talks ahead of his clicks, so the screen at boardT can sit plies behind the move he names ("…Rde8" pinned to a board with no rook on d8, while the record's own path ended at …Rde8). Rules now: (1) a gold record must replay its own path to its own fen (gate `src/test/danyaGoldSelfConsistent.gate.test.ts`); (2) when screen and path disagree, the moves he names decide (`scripts/danya-gold/fen-path-agree.py`); (3) a record the words fit nowhere is held out as `misfit`, never kept. Games 1-5: 123 records reconciled, 3 held out. The board session applies (1)-(3) to every video before it counts as gold.

**No full checks while building (David 2026-12-08: "we don't need full checks. we do that when we push to main"):** builders run NO tests at all (see BUILDERS ONLY BUILD); no `npm run typecheck`, no `tsc -b --force`, no full suite. The lead runs ONE typecheck at the merge before the rerun (it has to compile to run), and the full checks run when the work goes to main.

**Start every batch with these, so the next pass needs no rework (learned on games 1-5, 2026-12-08):**
the firing rules per family and each computer's FIRING row, the build-time check on his own board
(fires-<builder>.json, status rows with a why, never deleted), his rates as targets
(his-rates.json, both directions), cite ideas by danya-gold-r1 index, a fact fires on the board he
speaks in the right relation (no ±1-ply window), a pass the rerun's reads can't reproduce doesn't
count, one shared read per job (namedMovePrice), held-out videos never touched, commit at every step.

**What counts / what doesn't:** meta talk is outside the bar; viewer questions must be
ANSWERABLE the way he answers (computer 28, caption pass after the rerun); fragments are
filled from the captions (83 done). Never quote him (6+ words); raw transcripts never in
the repo.

**Ideas carry their play component (`comp`, 2026-12-08):** register (live/review), phase,
inBook, seat, tryDepth, boardType — first pass `derive-components.py`; register/phase/
boardType HANDED TO THE BOARD SESSION (`data/danya-build-backup/components/HANDOFF.md`
on danya-build-data) because only the picker timelines carry video time.

**Usage:** workers run only with queued work; builders capped at 3; agents get short,
owner-scoped briefs; the lead reads reports, not work in progress. Updates to David
every 8 minutes and the dashboard kept current (click-through `details` map).

**Where things live:** Haiku tags `/home/claude/haiku/merged/<v>/cNNN.json` (backup:
danya-build-data `haiku-merged/`); gap lists danya-build-gaps `scripts/danya-gold/
gaps-row*.owners.json`; duplicate review `/home/claude/dedupe-r1.json`; board session
files on David's Mac `~/danya-speedrun/dtpack/` (pick/, track/, arrows/). Nothing to
main until David says. Caffeinate on David's Mac stays on until done.

Started 2026-12-06 with David. Branch: `claude/danya-decision-test`. This file is the
build's memory: every rule David set, where the data lives, what is merged, what is open.
Update it in the same commit as the work. If something here disagrees with a chat
summary, THIS FILE wins.

## The goal (David's words, in order)
1. The coach (lessons, Learn, Review) says what GM Naroditsky (Danya) would say at that
   move, computed deterministically: no LLM at app runtime ("so it doesn't cost me money
   when people use the app").
2. Step 1: hand gold from his TRANSCRIPTS tied to exact FENs (not our notes — "they are
   missing key ideas").
3. Step 2: build EVERY missing computer, not a few ("Build everything that is missing").
4. Step 3: design/train the composer (and Learn's decider) to say ONLY the things he
   says, at the moments he says them.
5. Then work another game and repeat.
6. The narration TABLE: generated from ALL his videos and ALL positions; it is "a
   massively important part of the build" — double and triple check it.

## Locked rules (David, 2026-12-06)
- **WORD BY WORD (David 2026-12-07).** Gold is built and checked over his FULL original
  captions, cut into ~30-word pieces; every piece is accounted for (its gold ideas, or one
  allowed no-teaching reason) and the lead reads every no-teaching piece. Brief:
  `docs/danya-build/briefs/WORDBYWORD.md`, tool `scripts/danya-gold/build-ledger.py`.
  The tagger for the table is graded against gold built this way.
- **THE BAR IS 95%.** Every builder: ≥95% of its kinds' ideas computed as the same
  claim. Tagger: ≥95% recall and precision vs the hand gold (no kind below 90%).
  Composer: on held-out videos ≥95% of what it says is his idea, and ≥95% of his
  computed ideas are said.
- **Exclusions are reviewed BY HAND by the lead.** Valid only if: false on the board /
  refuted by the engine; the board truly does not exist; not chess teaching at all.
  NOT valid: "advice", "a judgement", "a try", "general", "recap", "not a board fact",
  "small talk", "off-topic". Tries are facts about the try's board (relation `try`,
  said "if …"); principles/habits/practical advice are triggered reads.
- **Nothing gets cut as small talk.** General principles, habits, practical advice,
  history, other games, clock advice, recaps: ALL are ideas and ALL get built.
- **Danya can make mistakes; we won't.** Where the engine refutes his claim, the gold
  marks it `checkerFlag` (his view). The coach says the engine-true version. Where his
  PRACTICAL move differs from the engine's best within a small margin, say his reason AND
  that the engine prefers another move (engine line behind Show the line).
- **Never quote him.** Ideas are in our words (≤15 words, never 6+ of his words in a row).
  Raw transcripts never enter the repo.
- **Speed.** Build and merge to the branch with as little delay as possible. No
  typecheck / gate suites while building; each builder runs only its own tests.
- **Main only when David says.** "It goes to main when I tell you it does. And that will
  be when we have a FULLY functioning coach." All checks (ship-check, gates, prod audits)
  run once, before that push — not during the build.
- **No game replay until the decider and composer are trained** ("Run a game only after
  the decider and composer have been trained").
- **Use many agents, at the same level of detail; agents strengthen the work, never
  detract.** Each builder gets its own worktree; the lead merges. A reviewer agent checks
  merged work for false lines / duplicates / voice / generality.
- **Play and review are separate (David 2026-12-06).** His live commentary while playing
  trains Learn/lessons (present tense, what he thinks at the board); his post-game review
  trains Review (retrospective, deeper, every job). Every gold idea carries `register`
  (live | review | unknown, from the video's game-end time `gameEndsAt`); the table and
  the composer fit each surface on its own register. Never train Learn on review talk.
- **Small tests first** (8-note bench subsets, not 40-minute runs) when testing a change.
- Keep David posted on progress, with honest numbers (say the inflated number AND the
  real one when exclusions are large).

## Never lose the work (David 2026-12-06: "I lost an entire branch once when the container got reset")
- Every builder pushes its danya-build-* branch to origin after every commit.
- The lead pushes `claude/danya-decision-test` after every merge.
- `scripts/danya-gold/backup-loop.sh` runs in the background (restart it after a reset:
  `setsid nohup scripts/danya-gold/backup-loop.sh &`): every 10 minutes it pushes every
  danya-build-* branch and commits the build's /tmp data (bank engine reads, tagger
  output, agent gold work — never raw transcripts) to the `danya-build-data` branch under
  `data/danya-build-backup/`. After a reset, recover /tmp from there.

## Data
- **Video bank** (his transcript tied to exact boards): 438 videos, 22,888 moments
  `{ply, t, fen, line, said}`. Gitignored. Recover:
  `for f in $(git ls-tree -r --name-only 09120f6 -- data/video-narration/); do git show 09120f6:$f > /tmp/bank/$(basename $f); done`
- **Hand gold:** `data/danya-gold-transcript/<videoId>.json` — 7 games, 903 ideas
  (first pass + independent checker + a sweep for dropped ideas; `source`: checker |
  sweep; `checkerFlag` = refuted by board/engine). Games: 6si_sctYAS0 (French Adv.),
  1671V8LrEwk (Italian), 26ZXZEiudhA (Scandinavian), 2Mys0GRUgM4 (KID Sämisch),
  475QvJRimkI (Caro Fantasy), lLkqjBOGgek (QGD), Y-a6cV08zDM (Scotch). The last two have
  no computed-matching yet.
- Older gold (our notes, superseded): `data/danya-gold/*.json` (123 notes).
- Agent work inputs (regenerate if /tmp is gone): `/tmp/tgold/input/<id>.json` =
  bank moments + bench-dump notes (`scripts/` bench: `DANYA_BENCH=1 DANYA_BENCH_READS=…
  DANYA_BENCH_IDS=… DANYA_BENCH_DUMP=… npx vitest run src/services/danyaBench.measure.test.ts`).
- Agent briefs: `docs/danya-build/briefs/` (BRIEF = label a game, BRIEF2 = label a new
  game, CHECK = second-pass checker, SWEEP = dropped-idea sweep, BUILD = builder rules
  incl. the 95% bar). Copy to /tmp/tgold/ when re-launching agents.
- Engine reads of every bank position (for the table): `scripts/danya-gold/bank-reads.py`
  → `/tmp/bankreads/reads.jsonl` (16,652 positions, depth 14, MultiPV 5, resumable).

## Baseline (before the build, on the 5 first games)
His ideas computed 28%, said 20%. Picking by fact type tops out ~1 line in 4 being his.

## Merged into the branch (2026-12-06/07)
- Lesson composer: a fact on the move's own squares leads (`thoughtComposer.touchesMove`);
  Learn door: the fact on their reply's squares leads (`learnTurnDoor.squaresChanged`).
- `opponentIntent` reads the seat. Lessons name the opening on the move that makes it,
  once a game (`lastSaidOpening`). `hisVoice`: picturePlan speaks.
- Computers: `evalWords`, `planIdeas` (owns the structure plan), `lineTactics` (no
  self-capturing pins, grouped repeats/mates), `whyNotMove` (king-walk only when forced,
  grouped check-king, drops a "loses" temptingRefuted owns), `squareReads`,
  `purposeIdeas`, `boardJudgements`, `habitMoments`, `tryLines` (60/63 tries),
  deeper opening book (`masters-explorer-book.json`, 42/43 theory ideas; QGD #11/#140/#141
  excluded as refuted by master games: lead to hand-review), `danyaSelect` composer
  (`COMPOSER_SELECT='danya'`, fitted on old facts — being re-fit).
- Coverage: tries 95%, book 98%, purpose 100%, squares 100%, tactics 96%, why-not 88%,
  plans 56%, habits 38%, evalWords 52/136 on the reviewer's count.

## Gold set (2026-12-07)
- 7 games + 5 ideas the lead restored (the adjudicator called them noise); KID's 36
  mid-game ideas are `live` with `boardMissing`. Every idea has a register.
- The 16 ideas the adjudicator disputed: the lead checked all 16 by hand, all stand.
- KNwKz9Ssi8c (Alapin theory speedrun, David's pick) — HELD OUT. First tagger:
  `/tmp/tgold/out/KNwKz9Ssi8c.final.json` (119 ideas, 34 computed, 15 said); a blind
  second tagger writes `.blind.json`; the LEAD is the third check, then commits it.

## The table (scripts/danya-table/, runs on David's Mac)
- Runs via Desktop Commander on David's Mac, `~/danya-speedrun/dtpack` (venv inside);
  key in `~/.deepseek.env`, loaded with `set -a; . ~/.deepseek.env; set +a` — never
  printed, never on a command line.
- 🔴 COST CORRECTED (2026-12-07): the reasoner costs ~$1.70 a video, chat ~$0.40 a pass,
  and the reasoner JUDGE was most of the spend. The balance is ~$1.65 and David's rule is
  "if it hits zero, use Haiku": NO DeepSeek calls now. Tagging runs on Haiku agents under
  the Claude plan limit (path below).

### The Haiku path (`scripts/danya-table/haiku/`, working copy `/home/claude/haiku`)
- `prep.py` cuts each video into the SAME windows as `tag.py` (env `SRC` = the bank dir);
  `PROMPT.md` is `tag.SYSTEM` word for word; `AGENT.md` tells an agent to take up to 3
  job lists (`next.py`, claims in `taken.txt`, jobs in `jobs100.json`) and re-read every
  chunk sentence by sentence before writing.
- `assemble.py` runs `tag.clean(keep_quotes=True)`, marks theory by book position, writes
  `tags/<vid>.json`.
- Quality: on 6si, hand-graded, recall ~97% and high precision. The extra ideas Haiku finds
  that he says but gold missed are KEPT once the lead verifies them (6 added to 6si gold,
  `source: haiku-extra`) — David: "I love that we found more ideas than he did … keep those".
- The bar is not 95: "as close as we can get to 100%". Next on gold: re-run 6si with the
  current prompt and grade a second gold video by hand.

### Every chunk is checked three times (David: "you are the third and final check")
1. Automatic: `common.validate` (moves legal on the moment's board; off-board moves KEPT as
   `movesOffBoard` / `piecesOffBoard`, never dropped).
2. A Haiku checker (`CHECK.md`, `next-check.py`, claims in `ctaken.txt`) re-reads the
   chunk and writes `cNNN.check.json` with `missed` and `false`.
3. The lead reads EVERY flag (`showflags.py`), then `merge-checks.py` applies them: fixes
   "we"/"I" to "the streamer", drops a false it cannot fix, adds every miss except pure
   filler (the FILLER pattern; every skip is logged in `merged/<vid>.log` so nothing is
   cut silently). Anything questionable goes to David (`flags.txt`).

### Tagging rules (all in `tag.py` v11 and `PROMPT.md`)
- NO hard word cap: an AVERAGE of ~12 words an idea (David: "lose the hard word count").
- An idea he says in a near-quote is KEPT with `needsRewrite` (it was ~9% silently lost);
  a paraphrase pass rewrites them before anything ships. Never ship 6+ of his words.
- Line consequences, comparisons ("X is better than Y because") and passing lessons are
  ideas. The streamer is never "they"; no double negatives.
- The side is per GAME (`common.side_at(t, bank.spans)`), never per video.
- Theory: ALSO the Theory tab, and it STAYS in Learn and Review.
- Cut only: false, engine-refuted, a board that doesn't exist, not chess teaching, example
  games from other boards and anecdotes (17 cut from gold, each with `dropReason`).

### Try lines the decider may say (David 2026-12-07)
- The decider passes only what triggers his teaching: per fact inside each computer;
  a computer with zero matches in his ideas is held, never deleted (it still feeds the
  record).
- A try line is said only if a real person would play it: scored by the human-move model
  at the student's rating (so the lines also fit the user), skipping obvious blunders and
  keeping lines that look like they work (a shallow-vs-deep gap).
- v8 on 6 videos: recall 98.8%, precision 94.1% (live 95.6, review 91.6) by the chat
  judge. The lead's hand check of all 78 "false": ~35 are the judge's error, ~33 real,
  ~10 undecidable => real precision ~97%, review ~94-95%. Real error classes: moves
  refitted to the board on screen when he talks about another board; sides in review;
  added reasons. v9 tagger fixes all three; the judge now gets the streamer's side and a
  board check, and `DANYA_JUDGE_MODEL=deepseek-reasoner` is being calibrated against the
  lead's hand count. Tag all 438 only after v9 clears 95/95 per register.
- tag.py retries a failed window 3 times and varies the temperature after bad JSON.


## 🔴 THE BANK LOST MOST OF HIS WORDS — fixed before the table (2026-12-07, David: "These are the mistakes that NEED to be avoided")
- Measured on 283 videos against the full YouTube transcript: the bank kept **43% of his
  words** (164 videos under half). Cause: the bank (scripts/video-align/) reads the board
  from the video's pixels and keeps the captions near tracked moves; where tracking is lost
  the boards stop and the rest of the game AND most of the review were dropped. This is
  why review looked thinner than play — it is not; it was lost.
- Some YouTube "en" captions are machine translations from a dubbed audio track ("tower"
  for rook, 153x in 475QvJRimkI). Use ONLY the **en-orig** track (his real speech).
  `dtpack/scripts/get-orig.sh` on David's Mac downloads en-orig for all bank videos
  (paced, resumable) into `dtpack/orig/`.
- `scripts/danya-table/fullbank.py` rebuilds the bank's `said` from the full transcript:
  every word goes to the board on screen when he said it. Boards past tracking loss come
  from the real game (chess.com PGN + clock fit, agent `danya-build-boards`).
- The gold set was built from the old bank: it must be EXTENDED over the recovered talk
  (Scandinavian, Caro, Alapin, QGD lost the most), with the lead's check, before grading.
- No table run on the old bank. Order: en-orig captions → boards recovered → bank-full →
  gold extended → tagger graded per register → tag all videos.

## Gold after the word-by-word pass (2026-12-07)
- 8 videos (KNwKz9Ssi8c held out), every caption piece accounted for (1,635 pieces); the
  lead read every no-teaching piece, every add, a sample of mappings. ~1,600 ideas.
- Every idea is re-timed from the ledger (the caption clock: the first piece that says it,
  `tSource: ledger`, old time kept as `tOld`) and its register recomputed from the REAL
  game end (from the transcript: "gg", "resigns", mate): Italian 898, Scandinavian 535
  (second game to 1565, `game: second game`), KID 1090, Caro 1804, French 900, Scotch 1052,
  QGD 1395, Alapin 1209.6. The old ends were the bank's last tracked board.
- Done (2026-12-07): every board and try idea checked against the VIDEO FRAME at its time
  (David: "pull up the actual video … take a screen shot"). `dtpack/grab.sh` pulls one
  frame per idea time (yt-dlp stream URL + `ffmpeg -nostdin -ss`, one process per video);
  `scripts/danya-gold/frame-board.py` reads white/black/empty on all 64 squares (white
  pieces are graded to the light squares' cream, so a white piece on a light square shows
  only its outline; his orange analysis arrows are excluded by saturation) and
  `screen-boards.py` + `apply-screen.py` match it to the bank (64/64 on hand-checked
  frames). Result: 731 matched; 367 set from the screen (289 carried a stale board — the
  old gold piled ideas on one board, e.g. "h5 stops Ng4" on a board 11 moves earlier — 78
  had none); 43 kept as the board before the move they name; 183 show a board outside the
  game (review analysis), flagged `screenCheck: screen not in bank`.
- Analysis boards (David: "The analysis positions are important … other lines … traps"):
  `analysis-boards.py` searches legal lines from the game positions (his named moves lead
  the beam) until the board matches the frame PIECE BY PIECE (`piece-reader.py`, nearest
  examples learnt from the matched frames; 99.6% of squares on two held-out videos — a
  colour-only read once swapped a queen and a pawn and scored 63/64). 161 ideas carry
  `screenFen` (the analysis board), `screenBase` (the game position) and `screenLine` (a
  legal ROUTE between them — the board is exact, the route is not always his move order);
  22 left, most side examples from other games.
- Opening theory: an idea whose board (analysis board first) is a position of the opening
  database gets `surface: theory` — ALSO saved for the Theory tab (David: "another category"); it is NOT removed from Learn (David 2026-12-07: "keep the theory for learn also … repeat ideas in theory and learn live play" are fine).
- Scandinavian game 2 is LIVE (11 ideas re-registered).

## Boards and registers in the full bank (2026-12-07)
- Recovered games are added only when their timing is real: a map hint, or a clock fit with
  slope within 0.15 of 1 and under 3 s error. 46 of 622 games fail — games he only REVIEWS
  (the Two Knights video shows a 2022 game of his at 23:26–34:36 with no clocks running; its
  fit had slope 0.39). Their plies were being called live play.
- Each live game is a span (`bank.spans`); `common.register_of(t, game_spans(bank))`:
  intro and in-game talk live, after a game's end review until the next game starts.
  Agrees with 1,477 of 1,516 gold labels (97.4%); the misses sit within a minute or two of
  a game's end, where recovered timing is fuzzy (475Q and KN run 30–60 s late on the
  frames). A frame clock check (running clocks = live) would close it if needed.
- The grader pins each gold idea to the moment on screen at its time (it used exact-time
  then first-occurrence of the board, which sent review ideas to the live moment).

## No video counts as done until (David 2026-12-07: "All runs should meet the gold standard")
1. tagged, 2. checked by the Haiku checker, 3. every flag read by the lead and merged,
4. its boards checked against the SCREEN by the piece reader (the gold standard: 99.6%
of squares). The board check is a script on David's Mac (frames at each idea's time →
`piece-reader.py` → the real board, analysis lines and other-game boards flagged as on
gold), never an agent reading images: an agent misreads pieces and costs the limit.
Why it is required: in 67 of the first 100 videos over a quarter of his words sit on the
last board the tracker saw (-Y5bZoD6TM0: 30 minutes of a second game on game 1's move 34).
Also from that video: the colour is unknown more than 10 minutes past a game's end
(`common.SIDE_AFTER_END_S`), so the tagger decides it from what he says.

## In flight (2026-12-07 evening)
- The Haiku run, CAPPED AT 40 VIDEOS (David 2026-12-07: "get some computers made before
  data runs out"): `jobs50.json` holds the 40 (`jobs100.json` the full list for later).
  Every finished video goes through the checker and the lead's check before it counts.
- One agent builds the missing computers (`danya-build-computers`); one fixes the
  decider/composer noise and the try-line usefulness (`danya-build-composer3`).
- Usage: all agents stop by ~9:15–9:30 PM CT (David's weekly limit, resets tomorrow).


## THE LOOP FROM HERE (David 2026-12-07 23:04–23:17, LOCKED)
"no claim of done without the measurement" — every computer counted only when a rerun shows his idea covered, hand-judged on its board.
1. Benchmark rerun of 5 games' gaps (561 no-computer ideas) on the merged computers. First 4 videos hand-judged: 8/200 covered, 13/200 with partials. lineTactics and squareReads fire on almost every board (noise, not coverage).
2. Full list of computers still needed, grouped by claim, each with his ideas under it -> a checklist David can see, ticked as each is built AND hand-checked on a real board.
3. Rerun the 5 games; anything still uncovered goes back on the list.
4. Train the decider and composer AS WE GO, not at the end ("training the decider and the composer as you go").
5. Then the next 5 games, and repeat until ALL NEEDED COMPUTERS ARE BUILT. The next 5 games also test GENERALIZATION: do computers built on the first games fire on his ideas in new games (knowledge) or only on their own boards (memorizing)?
6. After the next 5 games: TRAIN THE DECIDER AND COMPOSER, "a lot a lot" — "double and triple check the training of these two items, i feel like it will make or break this app" (David 2026-12-08 02:09). Held-out videos only; report precision (what it says is his) and recall (his computed ideas said), per register, with the inflated and the real number.


## Night of 2026-12-07/08 — results (measured, hand-judged)
- Builders on danya-build-computers3 (+computers4 merged in, compiles): moveStops landing, whyNotMove hands-square/lure/escapes/pawn-loose/ignores-threat fix, purposeIdeas aimsKing/clearsLine, lineCut guardCut, evalWords lineComesTo/developOverGrab, habitMoments x5, practicalReads defendsBoth, pushStopped exchange read, lineTactics says a shot only when new. Duplicates reverted by the builders themselves (shutsOut, moveStops push).
- Benchmark now also reads the next game plies after each idea's board ('ahead' moves, 1,033) — the transcript board is often a move or more early.
- First-5 gap rerun (561 no-computer ideas, hand-judged): 43 covered + 70 partial (was 15 + 11).
- NEXT 5 GAMES (8O4UG9NtUoM, 91lZ8sfu-XU, D7sbbap9lIc, DqBi8Zt412s, Mre1JH64oWs; 860 ideas from the checked Haiku table; data/danya-build-benchmark-next): random 80 hand-judged: 8 covered, 15 partial (10% / 29%). Tonight's computers fire on the new games at the same per-move rate (generalize as chess) but match his ideas rarely (~4 clean, 3 partial): they add true facts he does not say. The lever now is the decider/composer.
- Composer training input rebuilt on the merged computers: /tmp/c2/out/facts-merged.jsonl (7 gold games). 68% of its fact texts carry the old judge's labels; 32% (the new computers) are unlabeled. BLOCKED on David: how to label (DeepSeek judge offline / Haiku agents / by hand).


## THE PLAN, IN FULL (David 2026-12-08 12:44–12:57, LOCKED)
1. The 40 checked videos to the gold standard: his PLAY and his REVIEW ANALYSIS boards at 99.6%, non-negotiable ("if not, that gap widens the more games we train it on"). The board check picks among positions of his REAL chess.com game (recover-boards.py) so no impossible board can be read. EXCLUDED: sample games he pulls up from the database (famous players in similar positions) — left behind, not checked, not trained on.
2. List his idea types (claim shapes) from those 40 videos; flag them for the composer. THE DECIDER SPEAKS ONLY FROM THAT LIST, nothing else. The old always-said exemptions (move's top fact, opening name, danger step) are bad rules (David) — delete them; anything he says goes in as a type.
3. Then ONE GAME AT A TIME across the ~400 games: benchmark it, hand-judge every idea against our facts on its board, build the missing computers (no duplicates), fix the decider until every matched idea of his is said; the run across ~400 games is what dials in the decider (each type measured: fires vs. his idea there).
4. A computer counts only when it produces the WORDS HE WOULD SAY, matching his idea AND what actually happened on the board (board-truth checked, never his sentences copied).
Bars: boards 99.6%; computers/composer 95%.

## Next
1. When the 40 videos are tagged and checked: STOP Haiku (David: "I don't want to get
   too far ahead of our skis"). Agents move to building the missing computers.
2. The needsRewrite paraphrase pass.
3. Frame check of recovered games (identity/colour flags: -Y5bZoD6TM0 after t~690,
   0ipLPOAN_m8 c043, 3nyx KID section, KAH-POAsnyE 74-78) and of review boards (new
   videos' review ideas sit on one frozen board).
4. Train composer + Learn decider on the table; held out as close to 100% as we can get.
   Then replay a game for David.
5. Main only when David says.

## Composer re-measured on all 7 gold games (danya-build-composer2, 2026-12-07)
Tools: `scripts/danya-gold/gold-moves.py` (ties each gold idea to its game move; 864 of
920 have a board in the game), `src/services/composerGold.measure.test.ts` (walks every
move of the 7 games as a lesson does, one memory a game; LIVE = lesson writer + lesson
composer, REVIEW = Review writer + the 'review' composer surface; reads from
`scripts/bench/danya-reads.mjs`, depth 14), `scripts/danya-gold/judge-claims.py`
(offline deepseek-reasoner: which facts state the SAME CLAIM as each idea; hand check
of 30 matches: ~25 right, so "computed" is inflated by ~15%), `fit-composer.py`.
- Computed: LIVE 402/643 = 62.5% (judge), REVIEW 84/221 = 38%.
- Before: LIVE old door P .09 R .55; shipped selector (old facts) P .20 R .38 (held-out
  2: P .15 R .39). REVIEW door P .07 R .77.
- After refit on today's facts (k3/2), real composer, held out: LIVE leave-one-game-out
  P .26 R .32; 5-train/2-held-out P .23 R .35. REVIEW (own table, flag REVIEW_SELECT
  still 'order'): LOO P .13 R .33; 5/2 P .09 R .36.
- Why it stops there: a per-fact score over (computer, idea, about-the-move, mover,
  new) tops out near P .3 held out at any k (python sweep; stake/weight ranks and
  line-length/played-move features add 1–2 points). Recall is lost at the selector
  (252 of 402 computed live ideas held as not-his-idea), 200 of those in tryLines:
  ~39 try lines a move, each his at 1–2% whatever its claim kind or engine rank, except
  lines about the move actually played (15%). Noise said: evalWords grades, and the
  move-job family (moveJob / boardTeacher / fundamentals / moveAspects) saying one
  claim several ways. Review has too few labels (84) to fit.

## Computer building rules (David 2026-12-07)
- NO TESTS until every missing computer identified is built ("No more tests until all
  missing computers identified have been built"): build, hand-check one real board with
  chess.js, commit, push, next. The narration-table checks are not tests and continue.
- NO DUPLICATES. Before a new computer, grep for one that already computes the claim and
  extend it; a reason that names a motif asks the ONE classifier (detectTacticType) and
  the shared finders (pinGeometry.findPins / isRealSkewer, positionReadingService.findXrays,
  discoveredAttack, trappedPiece, findWeakSquares, findPieceQuality, castlingWatch, …),
  never a private ray walk. Every commit message names the existing computer it extended,
  or why none fits.
- THE LEAD DOUBLE-CHECKS every computer build for duplicates (David: "you're also now
  responsible for double checking the computer builds for duplicates") and merges any it
  finds on its own branch (danya-build-dedupe*), so the builders keep building.
  Done so far: why-not skewer and discovered (now named by the one classifier and the one
  skewer rule), the met-with-a-pin flag and the x-ray fundamental (findPins / findXrays) —
  merged into danya-build-computers2; findXrays gained a latent read (the line through one
  or two pieces of either colour) so his "Re1 x-rays the queen through e2 and e6" still
  fires; one unpin computer (purposeIdeas.unpin, extended to the king stepping out and the
  pinner taken; the fundamentals' copy deleted). Both builders merged on
  danya-build-computers-merged (00291290); across them: 'king-square' folded into
  pawnShutsKing and 'shuts-in-theirs' into pieceCage. pushStopped / passantHold stay
  (moveStops has no pawn-push kind; its 'break' is the masters' central break).
  Builder 1 (danya-build-computers) audited by the lead: goodForBad, kingQueenLine,
  queenCornered, complexMoot already ask the shared reads (its own dedupe commit 29ea9f23);
  uncontestedBishop, uncastledTarget, breakWaits, harmlessCheck compute claims no existing
  read makes (detectCentralKingDanger needs an enemy heavy piece on the file; the
  "check that does nothing" in coachFeatureService/pvPlayback is a silencing rule, not a
  computer).

## Narration-table merge rules added (2026-12-07)
- A checker fix that only says a FIELD is wrong (pieces/moves/squares) keeps the idea and
  flags the field; a fix that is a field instruction is ignored, the text stands.
- A board mismatch keeps his words for the screen rebuild (never bends his move to fit).
- A missed idea given as plain text is kept and flagged (`fieldCheck`).
- Merge-written grammar: "we/I + verb" becomes "the streamer + verb-s"; "I think" is dropped.
- Cut as not chess teaching: cheating/ratings drama, chat, biographies, TV shows, jokes,
  the clock, mis-clicks, "I'll explain after the game", another player's game he only
  mentions; the lead's own edits live in `lead.json` and survive every re-merge.


## Screen board reader — status (2026-12-07 night)
- `screen-learn.py` (pooled, theme-blind shape + shade + colour): squares 99.06% over the 40
  videos with each video's own boards; whole boards 63+/64 only 82%.
- `evalid` (pick the right position among the chain's candidates): 60–68% clear; about half
  the "wrong" picks score 64/64 on the NEXT board — the tracker's label is a move early, the
  reader is right; the real weak spot is close calls (two candidates within a square).
- NOT at the bar: nothing rebuilt from the screen enters the table. Next: run
  `screen-track.py track` on -B2wrOqn5sQ (frames already cut) and grade a sample of the
  rebuilt timeline against the frames by eye; only then the 438.

## OWED: time signatures on imported games (David 2026-12-08: "include time signatures when downloading games from chess.com or lichess … so we can incorporate the time narrations properly")
Checked in code (2026-12-08):
- chess.com import (`chesscomService.ts:71`) already reads `[%clk]` into `GameRecord.clockRemainingMs`, and keeps the full PGN (headers include `TimeControl`).
- Lichess import (`lichessService.ts:83`) asks `/api/games/user/…?max=…&pgnInJson=true` WITHOUT `clocks=true`, so Lichess PGNs carry no `[%clk]` and every Lichess game imports with no clocks. Fix: add `clocks=true` (and keep the `TimeControl` header it already returns).
- Neither import stores the game's time control as a field: `timeControlId` is set only for Play-with-Coach games (`CoachGamePage.tsx:1798`). Fix: store the base + increment from the PGN `TimeControl` header on every imported game, so the clock reads (timeTroubleDetector `clockReads`, Builder 1) know the base time without re-parsing the PGN.
- Then the clock reads run on imported games exactly as on the benchmark (per-move clock, time control, both ratings).
Not started: the builders are on the Danya list. Do it right after the rerun, with a test that a Lichess import carries clocks.

## Future work (David 2026-12-07: "add 1 and 2 for later work")
Proof that the computers are general, not fitted to the boards they were built from:
1. Score every computer and the decider on videos NOT used to build or train them
   (held out), per register.
2. Run every new computer over David's ~950 real games and count the positions it fires
   on; one that fires almost nowhere was written too narrowly, widen it.
Also later: steer Learn's opponent toward lines the table covers (a tie-break inside the
human-move model's plausible moves, never a weaker move; the focus chance outranks it)
— only if the computers fall short (David: "If the computers rock out the narrations …
this build won't be needed"). Measure first how often his games reach table positions.

## Known open issues
- `oneRenderer` gate counts templates in statusBand / wrongTryRefutation /
  CoachGameReview (pre-existing). Pre-existing failing tests: moveThoughtFacts ×2,
  planThread ×3, outcomeSentences, captureSaidOnce, chatAnswersEveryComputer, others —
  all fixed before main.
- 7 moveThoughtFacts tests fail (habits3 owns the fix).
- `setUpChance` says "their queen is lost" where the queen escapes (26ZX 21.Ng4).
- Our opening book stops ~15 plies: "book move" / "heavy theory" ideas need deeper data.
- Learn line "Take your pawn chain apart with their own pawns" reads wrong (seat).

## 🔴 BUILDERS ONLY BUILD (David 2026-12-08, repeated: "builders SHOULD ONLY BE BUILDING")
A builder writes the computer code and its fires rows, commits, pushes its branch and reports. It runs NO tests, measurements or typechecks. ONE exception (David 2026-12-09: "Ok to keep the small check"): the builder may run the small said-check — `spokenOn` on the row's own board, one node process at the 1200 MB cap — so it never writes a fire row its composer does not say. Every formal check (fires run, labeller, engine check, compile) stays with the coordinator. All checks run once, at the merge, by the coordinator. A builder brief that asks for a test is wrong.

## 🔴 THE COORDINATOR CHECKS AND FIXES EACH BUILDER'S WORK (David 2026-12-08: "this is your job after each builder is done ... you fix the things that need fixing")
When a builder reports done, the coordinator (not the builder, not a new agent) checks its work and fixes what is wrong, right then:
- every row's id points at the gold idea it names (match by idea text; renumbering drifts ids);
- every row's board is the corrected gold board (or a stated readFen one move away), never a stale one;
- two builders that disagree on one idea are settled on the board with the engine, the wrong row marked with the numbers;
- every status row's reason is checked on its board;
- the code change is read for noise it could add.
Then merge. No checks between builders beyond this read; one compile and the rerun after the last merge.

**Builders: three at most (David 2026-12-08 18:04: "Throttle back down. Three only again as builders").** The five-builder round on 2026-12-08 was a one-off; every round from here uses three.

## STATE — 2026-12-08 20:10 CT (restart from here)
Branch `danya-build-r1` (head after ff38e57f merge) holds all five builders + the fixer; it compiles.

**THE TEST IS THE FREE GRADER, NO MODEL (David 2026-12-08: "We have exact fens and know what he says. We can reconstruct and grade computers").**
The LLM judge (bench-judge.py, DeepSeek) is retired: DeepSeek is out of balance AND it was the wrong test — the
old benchmark read the engine's/game's move, not the move his idea is about. The grader:
1. `scripts/danya-gold/grade-jobs.py <gold-dir> <jobs.json>` — per idea the (board, move) pairs: the exact board
   with every move his idea names that is legal there, plus the move that MADE the board read on the board
   before it (game bank /tmp/bank-boards). Ideas naming no move get the engine's best move (their board facts).
2. `DANYA_GRADE=1 DANYA_FACTS_DIR=<bench dir> DANYA_GRADE_JOBS=<jobs> DANYA_GRADE_SEATS='<json>'
   DANYA_GRADE_SHARD=i/2 DANYA_GRADE_OUT=… npx vitest run src/services/danyaGrade.measure.test.ts` — one read per
   UNIQUE board+move, appended per read (a restart keeps what is done). Missing engine reads are read first
   with Stockfish d12 MultiPV 5 into the bench dir's reads.jsonl (white-relative cp, like bench-prep).
3. `python3 -I scripts/danya-gold/grade.py <facts.jsonl …>` — exact (a builder's fires row), match (same
   move/square + the idea's kind of claim), partial, missing.

**THE RULES ARE THE ROOT CAUSE (David: "It's gotta be the rules when the computers fire").** Proven on the
standing: `evalReading` says the standing WITH its reason, but fired only when the band changed or the eval
swung 40cp; he says it on stable boards. Next step (David: "remove the rules and figure out the proper way after
we see what fires naturally"): `DANYA_RAW_FIRING=1` (src/services/firingSwitch.ts, off by default — app
unchanged) bypasses 12 WHEN-rules (table in the fixer's commit 1cdd527a/cc5c923d). Grade with the rules OFF,
compare what fires against how often he says each kind (his-rates.json), then write each rule from that data.

**Clock:** no computer was missing — `timeTroubleDetector.clockReads` via habitMoments; the facts reader now
passes clocks from `<bench dir>/clocks.json`. Games 6–10's bench dir (danya-build-benchmark-r2) has NO
clocks.json yet: clock ideas there cannot fire until it is built.

**Games 6–10:** gold `data/danya-gold-r2` (860 ideas, name-checked: 36 off-board); bench `data/danya-build-benchmark-r2`
(seats in danya-build-benchmark-next/seats.json). Graded rules-off in parallel with 1–5. Their misses → builders.

**Manager rules learned tonight (all David, 2026-12-08):** builders ONLY build, max 3; the coordinator checks
and fixes each builder's work when it reports (ids, boards, disagreements by engine); everything merged at
once, one compile, then the grade; no timers — the coordinator watches directly; every long run saves per item
and survives a machine restart; before relaunching a run, kill EVERY worker of the old one
(`pkill -f vitest`, check `ps aux | grep "conditions node"`) — orphan workers doubled the grading on 12-08 and
cost an hour; facts not guesses in every claim.

## THE PLAN FROM HERE (David 2026-12-08 21:19–21:20: "get the 40 done and then make the rules for when computers fire" → "solid plan")
1. Build computers across all 40 videos with the firing rules OFF (`DANYA_RAW_FIRING=1`), 5 games at a time:
   gold (flatten the board-checked ideas + name check) → grade-jobs → missing engine reads → grade (rules off) →
   misses → 3 builders max (build only) → coordinator checks/fixes → merge → next 5. Grading runs continuously.
2. Collect "when he speaks" per game move as we go (gold kinds per ply + engine features: swing, top-move gap,
   check, capture, phase, material) — `/home/claude/fit/plies.py` is the first cut (games 1–5: 301 moves).
3. After the 40: fit one firing rule per kind on those ~2,400 moves (the simplest condition that keeps his
   ideas and brings the fire rate to his rate), test on the held-out videos, then write each rule into its
   computer. First leads (games 1–5, thin): a swing of 80cp+ doubles tactic-found and decision-weight; an
   only move (best 100cp+ clear) silences plans and move purpose; a check raises evaluation.
4. Then train the decider and composer on what fires under the fitted rules.
Grader caveat to fix before rules lean on it: it credits long facts that name many moves (tryLines took 77
"best match" spots); credit a fact only for the claim the idea makes.
Games 11–15: -FRuDd_oXz4, -Y5bZoD6TM0, 0ipLPOAN_m8, 1AMYr01rkHE, 1rcEbI44WqE (next non-held-out in GOLD-CHECKLIST).
David's favorite 3Qw4AL8RDOw (Scandinavian Modern speedrun) is not board-checked yet — add it to the board session's list.

## STATE 2026-12-09 2:40 AM CT (merge head danya-build-r1 6114c283)
| games | ideas | match | partial | missing | builder rounds |
|---|---|---|---|---|---|
| 1–5 | 853 | 412 (50%) | 234 | 142 | b1–b5, fixer, repairs |
| 6–10 | 860 | 403 (47%) | 228 | 229 | ba/bb/bc |
| 11–15 | 1,605 | 679 (42%) | 480 | 406 | ba3/bb3 + bc4 leftovers |
| 16–20 | 1,508 | 691 (46%) | 433 | 377 | ba4/bb4 |
| 21–25 | 1,266 | grading | | | Dj_hLEdDpAg, HvrXmUORIcQ, INCkZzSMk98, J4WzTSR3hmo, JzGMXud3GWE |
Fires check on each round's own reads (2026-12-09): 16–20 116/116, 11–15 174/174 (every fire row fires; status rows carry a why).
Skipped as games 21–25: -B2wrOqn5sQ (commentary on other players' game — no seat), HiCeU8tIh0U (bank game not on this machine).

**How a round is run (so every 5 games are built the same):**
- Gold: flatten `wt-data2/.../board-check/haiku-merged/<v>/cNNN.json` (moments → ideas, 'text' → 'idea', chunk, moment)
  into `data/danya-gold-rN/<v>.json`; seats from the bank game (`/tmp/bank-boards/<v>.json`, account vs white) into
  `data/danya-build-benchmark-rN/seats.json`.
- `/home/claude/fit/prep.sh rN`: name check → off-board marks → jobs → engine reads (d12 MultiPV 5) into the bench dir.
- Clocks: `/home/claude/fit/clocks.py <bench dir> <videos>` builds `clocks.json` from the cached chess.com archives
  (`/tmp/chesscom-cache`, the games' own [%clk]); chess.com itself is 403 from this machine.
- Grade rules-off (2 shards, `/home/claude/grade-driver.sh` holds every launch line; resumable), then grade.py, then
  gap lists: missing ideas, lessons = practical/principle/habit, board = every other kind but history/other-game.
- Each round's rows live in their own fires file; check them with `/home/claude/fit/rowcheck.py <file> rN` (gold id and
  text, san in the idea's own pairs, seat, held-out, a why on status rows, duplicates) and on their own reads:
  `DANYA_RAW_FIRING=1 DANYA_FIRES_FILES=<files> DANYA_FACTS_DIR=<bench dir> npx vitest run src/services/danyaGoldFires.test.ts`
  (rules OFF, like the build and the grading: a row that fires only once the WHEN rules are lifted — Dj#209's
  development plan — is still a computer that says his idea; the rules are fitted after the 40).
  Reads dirs: 1–5 `danya-build-benchmark`, 6–10 `-r2` (NOT -next: it has seats only), 11–15 `-r3`, 16–20 `-r4`.
- Never launch 3 builders while 2 grading shards and a fires run share the 4 CPUs / 8 GB: the grading workers time
  out at startup (vitest-pool) and the compile is OOM-killed. Builders start once a round's gap lists exist.

## Linking two computers (David 2026-12-09: "linking is best when it's called for")

Some of his ideas are two different calculations said as one (the try computer finds "if …g5, the bishop falls", the eval computer says "White is clearly better"). A LINK joins the two facts into one before the decider sees them. Code: `src/services/factLinks.ts` (`FACT_LINKS`, `linkFacts`, wired at the end of `moveThoughtFacts`; worded by `teachingSentence.renderLinked`). The rules every builder follows:

1. **Link only two DIFFERENT calculations made by two DIFFERENT computers.** If the missing half is the same calculation, finish that computer instead — a link must never hide an unfinished computer.
2. **One computer, one job.** Never add a second, different calculation to a computer to close an idea (the eval-words computer is already carrying too many jobs). Build the second computer and link it.
3. **Exactly two facts per link.** No chains, no fact in two links; the first matching row wins.
4. **Every link needs an anchor on the board:** a shared square, or the same move. No anchor, no link. When only one half fires, it stands alone as before — a link never forces a pairing.
5. **Each half must be true and sayable alone.** A link never makes a wrong half right.
6. **Links live only in `FACT_LINKS`,** each row naming the gold ideas it was made for and why. No other file joins facts.
7. **The joined fact is ONE idea everywhere:** it keeps the lead's computer, carries both halves' claims plus `link:<id>`; the fires row names the lead computer and a claim from the joined text; the labeller verifies the joined sentence; at the fit the link gets its own firing rule and fires both halves or neither — never one half.
8. **A link is used only where the labeller's note says the other half is already said by another computer on that board.**

## What "built" means (David 2026-12-09: "the final check to make sure the computer actually does what it claims to do")

An idea counts as BUILT in the ledger (`scripts/danya-gold/ledger.py`) only when all of these hold, measured, never claimed:

1. **It fires on his board.** Its fire row passes `danyaGoldFires` on its own board; the check writes what the computer actually said, with the commit (`audit-reports/danya-fires-proof.jsonl`).
2. **It says his whole idea.** A labeller reads that recorded sentence against his idea and marks it `full` (`audit-reports/danya-verify-*.json`). `partial` and `none` reopen it.
3. **It is SAID on that board (David 2026-12-09: "In the position the computer was made from, it needs to be 100% said").** Computed is not said: the composer must keep it. The fires check runs the real composers on the same board (`spokenOn` in `src/test/danyaFactsOn.ts`) and records what Review and the lesson keep (`spokenReview`, `spokenLive` in the proof). Review — the deep dive that says every job — must say it; a row whose idea the composer drops is open (`fires but the composer does not say it`), and it is fixed in the decider / composer, never by loosening the check. Learn's one-reason turn is recorded too, for the fit.
4. **On the final code.** The proof file is rebuilt from scratch by the last fires run on the final merge; a computer changed after its proof is unproven until that run.
5. **With the firing rules ON (after the fit).** The same rows run again with `DANYA_RAW_FIRING` unset; every idea must still fire on his board, and one that goes quiet is named.
6. **Noise is dialed in later, not a build gate** (David 2026-12-09: "noise, we will dial in as we get through the ~400"). The rules-on run still records how often each computer speaks on the other boards, so the fits have the numbers. A noisy computer is not reopened for it YET: once the ~400 are in and noise is dialed in, noise becomes a gate too.

Until 5 runs (after the fit), "built" means 1–4. A wrong board, a "not built" row and a word-grader "match" are never closed by themselves: a wrong board stays open until re-boarded, a not-built row stays open, and a match stays open until labelled.

## The builder-done stop (David 2026-12-09: "make sure these checks get done once the builder claims it's done")

When a builder reports done, the coordinator merges it and runs, before anything counts:
1. `/home/claude/fit/builder-done.sh <branch>` — every status row has a why; every fire row's move is legal on its board; the fires check (rules off) on the builder's rows, writing what each computer actually said (`danya-fires-proof.jsonl`); the verify input; a random sample (a fifth, at least 5) of its excluded / depth-dependent rows.
2. A labeller on the verify input: each said sentence against his idea → full / partial / none (`danya-verify-<branch>.json`). Only full counts as built.
3. An engine checker (depth 18) on the status sample. If the sample holds, the rest stand; if any is wrong, all of that builder's status rows are re-checked.
4. The compile.
Then the ledger. A builder's "done" is a claim until these four pass.

## The ledger's rules (all of them; update this list whenever one changes — David 2026-12-09)

`scripts/danya-gold/ledger.py` counts every idea of every round. An idea is CLOSED only by:
- **built** — a fire row that the fires check saw fire (proof recorded), that the Review composer SAYS on its own board (`spokenReview`), AND a labeller marked the said text `full`;
- **a status row that holds** — excluded / depth-dependent, with a why, not rejected by the engine check (`danya-status-*checked.json`);
- **a wrong board resolved as not his board** — the re-boarding (`danya-reboard-*.json`) proved his claim false on every candidate board, or found no board (a general remark);
- **a labelled said / remark / not-chess** — a labeller (never the word grader) marked it.
- **set aside as a remark** (David 2026-12-09: "Remarks like that set aside for now. Ie the black has no fun opinion statements we don't need right now") — a lesson idea a labeller marked `remark` (an opinion or aside about the position, e.g. one side "has no fun", with no chess claim to compute) is set aside, not built and not open. It may be revisited after the fit; until then no builder works on it.

Everything else is OPEN, including: an exclusion for a reason the locked rules do not allow (taste, judgement, general, advice, not a board fact, with no engine numbers); a fire row never seen firing, or computed but not kept by the composer, or not yet checked for that, or said only in part / something else; a "not built" row; a wrong board not yet resolved, or re-boarded (then a build target); an excluded / depth-dependent row the engine check found wrong or unclear; a word-grader "match" or "exact" not yet labelled (the grader is right about 1 in 5); a round with no grade file (every idea in it).

Checks that keep it honest:
- **The builder-done stop** (above) on every finished builder.
- **Status-row sampling:** a random fifth (at least 5) of a builder's excluded / depth-dependent rows go to the engine at depth 18; one wrong or unclear row and ALL of them are re-checked. (2026-12-09: 2 wrong + 2 unclear in 40, both wrong ones depth-dependent → all 216 re-checked.)
- **Every rule change is written here in the same commit.**

## Purpose before description (David 2026-12-09: "The purpose has been missing since day one … stop saying what the move did")

Of the word grader's "matches", the labellers found most partials name his move (often inside a played-out `tryLines` line) without his POINT: why it is good, bad, a trick, or worth trying. The point is the idea; what the move did is not. Builders working partials build the PURPOSE (the reason it is played, or the reason it fails) and the composer must lead with it. A move played out in a line is never counted as saying his idea.

## A row names its board (2026-12-09, found by the status-row engine check)

The packets' `fen` is sometimes the board AFTER the move, or carries the wrong side to move: 7 of 34 excluded rows checked had numbers that only matched a rebuilt board. Every row is read on the idea's `pairs` (fenBefore, san) from `danya-grade-jobs-rN.json`, or the builder checks the side to move and the move's legality before writing it, and every `why` names the board its numbers come from. An excluded / depth-dependent row the engine check finds `wrong` or `unclear` reopens (the ledger reads `danya-status-*checked.json`); an unclear one goes to re-boarding.

## Only his ideas are spoken (David 2026-12-09 22:48: "I only want Danya's ideas spoken. The other facts/computers are only there to help compute what he would say. We need to silence those narrations and only allow the Danya phrases")

This is plan step 2 ("THE DECIDER SPEAKS ONLY FROM THAT LIST, nothing else"), now enforced. The list of his idea types is the claims of his built fire rows (computer + claim shape), one table. A fact whose claim is not on the list is still COMPUTED and still feeds the record and the other computers, but it is never spoken on any surface where the coach narrates: Review, Learn, tactics, puzzles, My Mistakes, the endgame lessons, the trainers and every other narration (David 2026-12-09 22:52: "Any place the coach narrates needs to speak his ideas. Except the opening tab. But tactics, puzzles, etc need to speak like him"). The OPENINGS tab is exempt: its lessons keep their own narration. CHAT is the exception (David 2026-12-09 22:50: "Chat needs to be able to answer questions about whatever is asked. But it needs to be answered in the manor Danya would answer it"): a question may be answered from any computer, but the answer is worded the way he would say it (his register, his idea shapes), never as a raw fact readout. Review gives every move (both seats, graded moves too) its thought, so every idea of his can be said on its own board, and only his types speak there. The always-said exemptions (move's top fact, opening name, danger step) are not on the list unless he says them. The ledger's "said" is measured on the real Review walk with this filter on.

## Review says the theory of the line played (David 2026-12-10 00:29: "Let review say them, theory button is deeper dive than reviews theory section. Reviews theory is a review of the line that was played. The theory button dives down all of the popular lines that could be played. We are not touching kids")

This REPLACES option B (2026-11-12) for Review: the Review walk computes the book facts of the line actually played (the usual reply, the main move, how often masters play it) and says them where he would. The Theory button stays the deeper dive: every popular line that could have been played. The kids' section (/kid) is untouched by this build: no gate, no change.

## Building is paused; only saying is worked (David 2026-12-10 00:34: "Stop building new computers. The only thing working on now is getting what we have built being said in the right places.")

No new computers and no new fire rows for unsaid ideas. The only work is the decider / composer / gate (B3): every built idea said on its own board in Review, with only his ideas spoken. Builders B1 and B2b are stopped; their dumps are stopped. Building resumes when David says.

## ROOT CAUSE: why built ideas were computed but not said (found 2026-12-09/10)

The computers DID fire on their own boards (worker6, raw firing: 940 fired across r1–r7); 300 of them were not said in Review. Two causes, nothing else:
1. **Review did not think every move.** The full thought ran only on the student's moves, opening moves and the opponent's moves the need score picked; never on a graded move; and teaching computers (situationLesson, habits, tries) were excluded on the assumption the facets say them. Fix: every move gets the thought (both seats, graded moves included); a computer is excluded only when the move's own facets carry it.
2. **The "already said" test was too broad.** One same-idea / say-once check matched things that are not the same idea: every fact of a move shared one claim (move:<uci>…), every try verdict had the empty claim try:verdict:, eval facts of different computers matched, the full-name-once rule held facts for naming a square twice, and the say-once memory spanned the WHOLE game instead of rule 3's "the last few moves". Fix: a fact is known by its own claim; claims match only within one claim namespace and family; full-name-once only on lesson/chat; say-once only over the last few moves.
A third, in the CHECK not the app: spokenOn's review register called composeThought directly, a Review that does not exist. It now runs the real Review walk (buildReviewSegmentsForTests → reviewSegmentSteps). Every "said" is measured there.

**More roots found 2026-12-10 (fixers A/B/C/D + B3, merged to danya-build-r1 at 211eefbe, typecheck clean):**
3. **A fact with no idea crashed the walk.** offMainRoad's fact had no idea; composeThought threw on it whenever a record was present, and the check swallowed the throw, so every later move of any game that left the main road said nothing (all of 475Q). Rule: every fact carries its idea — the push refuses an idea-less fact and names it.
4. **A fitted selector vetoed his ideas.** `selectedByDanya` held built ideas as not-his-idea. Deleted. Rule: every built idea is handed to the voice; nothing fitted may veto it.
5. **Say-once matched by category, not claim.** It matched a fact's family key (e.g. any earlier pin lesson held a new one), deduped by computer or by idea category (REVIEW_OWNS_IDEA and the other idea tables, deleted), and the thought and a facet each held the same claim for the other. Rule: say-once matches a fact's OWN claims, within the last 6 plies (rule 3) — every Review memory included; only true once-a-game frames (the opening's name) stay once a game; when the thought says a claim, the facet with it steps aside.
6. **The gate keyed his ideas by computer.** One idea can have two producers (readTrade / tradeJudgement); the copy that survived was held. Rule: the gate matches the claim shape whichever computer says it, from the claim's verb.
7. **Review never read the board after the move,** so tries and why-not there never ran. It now reads the next move's candidates.
**No silent drops (rule):** every fact Review drops records a held row with a named reason (`facet:<reason>`, `already-said`, `try-cap`…). A fact that leaves the walk unnamed is a defect.
**Truth fix:** a try "wins" material only if the other side cannot take it straight back (tryLines.winsRead; "d4 …exd4 wins your pawn" in the Four Knights was false — Nxd4).
**Ideas on his analysed lines are SAID (David 2026-12-10 08:30: "Say them! Obviously.")** — an idea on a line he analyses (a board that is not a game move) is spoken by Review when it plays that line out (a try / the line played out), never set aside.
Known fragility, not fixed: the gate matches a claim as a contiguous substring, so wording inserted inside a claim silences it — add new words after the claim.

## THE BAR, RESET (David 2026-12-10 08:40: "The plan is to build a coaching chess app that speaks like him. That TEACHES like he does." + "I agree with your final points. Add this to plan.")

The goal is a coach that teaches like him, not a copy of every sentence he says. So:
1. **Ideas that are not on the board are dropped** (not open, not built, not counted): the clock, his remarks about people ("people forget", "beginners miss"), opponent tendencies, and his personal choices where the engine disagrees. Joins the judgement and remark set-asides.
2. **It does not need to be perfect.** The 95% bar is replaced. Measured on HELD-OUT videos only (split by video, never fitted on):
   - **Recall** on board-computable ideas: target 85–90%.
   - **Precision** on when he speaks (said at the moments he speaks, quiet where he is): target 60–70%.
   - **His order:** the most important idea first.
   - **Nothing false: 100%.** This one does not bend.
3. **The fit** (see RESEARCH-decider-composer.md): finish the labels, re-measure on r1, build the per-move feature table across the 40 videos, fit one small readable model per idea type for "does he say this here" (the decider) and a ranker for the order (the composer), test on held-out videos, then write the fitted weights in as the firing rules.

**TO DO, in order (David 2026-12-10 08:47; counts from the ledger snapshot of 12-10 00:43, 9,266 ideas over 37 videos, 4,509 open, before tonight's fixes):**
1. Merge danya-fix-unfired's last commits (the bench-fan fix) into danya-build-r1; re-run the ledger on r1 so tonight's fixes close what they closed.
2. Labelling still owed: grade the 568 never graded; label the 204 lesson ideas; resolve the 228 on the wrong board.
3. Apply the off-board drop (clock, remarks about people, opponent tendencies, his choices the engine disagrees with) across every open bucket.
4. Check the ~400 never-seen-firing rows nobody looked at (sample: ~7 in 10 already said); trace the 2 game-move ideas still dropped with no named reason (OE2p#75 tryLines, #54 habitMoments).
5. Wire Review to say ideas on his analysed lines when it plays that line out.
   **Order changed 2026-12-15 (David: "I don't think we need a run until we have built what we need"):** no measuring run before the build. Off-board drop + labelling + build first (theory videos -FRuDd_oXz4, 358seoKegqA, 6si_sctYAS0, PmStO-m1Eu4 first; KNwKz9Ssi8c stays held out), then ONE run, then fix what it shows built-but-not-said.
   **The run carries a TRUTH CHECK (David 2026-12-15, asked for Lean-style proof):** every sentence said on those boards has its board claims verified exactly (chess.js) and its material/win claims verified by the engine (depth 18); every failure is listed. Lean itself is not used: exact claims are already certain by calculation, and engine verdicts are evidence, not provable.
   **Coverage (David 2026-12-15: "Coverage. Maybe we use it when we are doing the full check?"):** the truth check needs only a board, not his labels, so at the full check it ALSO runs over boards outside the 40 videos — the held-out videos and a few thousand positions from ordinary games (David's record, the Lichess sample already in the repo) — so a computer that is only right on his boards is caught. Same check again on the fitted rules after the fit.
6. Build what is left on the board (est. 15–30 computers, mostly extensions); fix the partly-said (1,130 + 95) that a computer can carry.
7. Tests + ship-check on r1.
8. Feature table across all 40 videos (per move: each computer's output + swing, best-move gap, check, capture, phase, material; which of his ideas he said).
9. Fit on training videos, test on held-out videos only: the decider (does he say it here) and the composer (his order), against the bar above.
10. Write the fitted weights in as the firing rules; muted prod audit; main only when David says.

**Builders stop at the tail (David 2026-12-15 08:01: "Stop at the tail").** Build the group that closes the most ideas first; when the next-best group closes fewer than about 5 ideas, stop and list the rest (tail-A/B.json) — the held-out test decides what from the tail is worth building. Training set = 37 videos; held out and never built on: KNwKz9Ssi8c, Y-a6cV08zDM, lLkqjBOGgek (fresh videos from his other 280 can join the test set at the fit). The three non-speedrun videos (JzGMXud3GWE, -B2wrOqn5sQ, AtNlFBWBWPw) go last.

**The try cap is a firing rule (David 2026-12-15: "So our cap is wrong. Find the mathematical pattern that he uses to determine which lines to explore").** Measured on the 37 training videos (scripts/danya-fit/TRIES-FINDINGS.md on danya-build-r1): when he explores a line it is one 71% / two 20% / three+ 9% of the time; he does NOT choose by closeness in eval (flat 11–13% from 0 to 200cp), so "a second only within 50cp" is not his rule; the move played (45%), the engine best (33%), captures (27%), attacks on a bigger piece (25%) and club popularity raise the chance; 47% of his lines are none of these and the model is weak (held-out AUC 0.61). So: with the rules off (`DANYA_RAW_FIRING`) the cap holds nothing — the build measures recall on every try — and WHICH tries speak is set at the fit, with "what a player at the student's level would play" (the humanMove model) as the next feature to test. The shipped app keeps the old cap until the fit replaces it.

**The WHY is the most important part (David 2026-12-15 09:13: "Is the explanation of why it needs care said?" → "That is the most important part.").** An idea is closed only when the sentence spoken on its board carries the why — the reason or the consequence — not just the fact. Every fire row stores the FULL sentence as the Review walk spoke it (`said`), and the coordinator reads that, never the matching fragment.

## 🔒 ONE VIDEO, LOCKED IN: -FRuDd_oXz4 (David 2026-12-15 09:29–09:30: "We need to go move by move, idea by idea, and not count anything done until that video is mirrored. Stop the agents." → "Pick one video. Make it a theory speed run. This is the one we lock in.")

- **The video:** -FRuDd_oXz4 — "Mastering the Four Knights Game | An Aggressive Approach | GM Naroditsky's Theory Speed Run" (373 ideas; 111 set aside; 262 count). Picked because its mirror sheet, board checks and video links already exist (audit-reports/mirror--FRuDd_oXz4.md on danya-label2) and both app gaps found on 12-15 were found on it.
- **Nothing else is worked and nothing is counted done until this video is mirrored:** move by move, idea by idea, each said IN FULL with its why, on the board confirmed against the video. The other 36 videos wait.
- **State when locked (first sheet, coach column not yet the real Review walk):** whole 39 (generous: 2 of 7 sampled were verdicts without a why), fact-without-why 3, missing 220, boards not confirmed 19.
- **All agents stopped 09:29.** Work in progress saved on danya-build2-B, danya-build2-C, danya-label2; danya-build-r1 holds the merged state (2ed7eb73).

**On the locked video the coach says ONLY what he says (David 2026-12-15 09:45: "clear out any previous talking rules, silence everything, except for what he says").** For the mirror of -FRuDd_oXz4 no earlier talking rule decides anything — not importance, need, say-once, the try cap, the facet memories, the his-idea shape table. On each move the coach's output is exactly the computed sentences that carry one of HIS ideas on THAT move (in full, with the why), in his order; every other computed sentence is silent. An idea of his with no such sentence is MISSING and gets built; a sentence that is false or junk is fixed at its computer even though it is silent. Only the truth rules stay. The talking rules for users' games are rebuilt afterwards FROM the mirror (the fit) — nothing old is carried over by default.

**The whole road (David 2026-12-15 09:48: "That is the 37 videos we use to baseline with. Then we run the rest training. By the time we are done with the 370 ish games we should have a fully trained coach that can teach users."):** (1) mirror the locked video; (2) mirror the rest of the 37 the same way — the baseline; (3) rebuild the talking rules from the mirrors and train on the rest of his videos (the ~320 tagged ones); (4) a set of videos stays held out throughout, never built or fitted on, to test that the coach teaches like him on games it has not seen.

**Only a 100% mapped game is mirrored (David 2026-12-15 09:50: "We only mirror games that are 100% mapped" — the labeller "needs to be precise and attentive to the details").** Mapped = every idea of the video has a record: its second in the video, the idea in our words WITH his reason, the exact board (game move, or a line with its moves from a game board, verified by replay), whose line, and proven evidence that what he names is true there — or a set-aside with its reason. "Unsure" is unmapped. The map of the locked video is audit-reports/map--FRuDd_oXz4.json (danya-label2); the coordinator checks it record by record before the mirror uses it.

## 🔴 THE MIRROR, AND THE WHY IS AN ABSOLUTE MUST (David 2026-12-15 09:16: "If we're not getting the why then this entire build is pointless! That's an absolute must! Our coach needs to speak his entire reasoning! The 37 sample games should almost be a complete mirror of his speed run game. Move for move, word for word (or idea for idea) because we are making our own words. We cannot skip the why!")

- **The target on the 37 training games is a near-complete mirror of his speedrun:** move for move, idea for idea, in our own words (never his sentences), with his ENTIRE reasoning on each move.
- **A fact without its why is not said.** No idea is closed, in any ledger status, unless the sentence spoken on its board carries the reason or the consequence he gives. "X is a mistake" without what it allows is open. This overrides every earlier "said" label: closed rows are re-read for the why (why-audit), theory videos first.
- **THE TAIL RULE IS LIFTED (David 2026-12-15 09:18: "the build is not done until we mirror his video! That's the entire point of this!!!").** "Stop at the tail" (08:01) is withdrawn: builders build until every on-board idea of his on the 37 games is computed and said with its why. Groups are still worked biggest first; one-off ideas are built too, by extending the nearest computer (never a special case for one board). Off-board ideas stay in the human-lines pool.
- **The measure is the mirror sheet:** per game, per move — his ideas (our-words gist) beside what the coach says on that move, each marked whole / fact-without-why / missing. That sheet, not a count, is what "done" is read from.

## The human lines: kept as a pool, 1–2 a game (David 2026-12-15 07:54: "I like those statements because they make coach sound human, but when he says them doesn't need to match exactly. Same with the other statements we are skipping for now. Maybe 1-2 statements per game ish.")

His off-board statements — mindset advice to the student ("trust yourself", "don't play scared"), remarks about people, opponent tendencies, the other set-asides — are NOT built as board ideas and NOT counted toward the bar, but they are not thrown away. The labeller tags each as a **human line** with its kind and the kind of moment it fits (after a mistake, when ahead, under attack, a long think…). Later one small computer says about 1–2 a game, in our own words, rotated, at a moment of the fitting kind — never matched to his exact timing, never a claim about the board, never on top of a teaching line.

## His judgement calls are set aside (David 2026-12-10 00:42: "Exclude judgment for this list entirely even during next audit rounds. I don't want to hear about them anymore. The others need to get fixed")

Every open idea of kind `evaluation` (his assessments: "very solid", "passive", "too slow", "high-risk", "White is better") is set aside: not open, not built, not reported, in this round and every later audit round. The ledger counts them as `set aside (judgement)`. A judgement idea already said stays closed. Everything else open still gets fixed.

## The concept: this IS a chess neural network, built by hand (David 2026-12-10 01:06: "I think building a chess neuro network is possible and something we are doing regardless. It might help us figure out how to dial in the d and c.")

Read the build as a network, because it tells us how to train the decider (d) and composer (c):
- **Computers = features (the hidden layer).** Hand-built, board-true, readable. This is the truth layer and stays hand-built: it is why the coach cannot invent chess.
- **His ideas on his boards = labels.** Gold ideas per ply are the training set; the held-out videos are the test set.
- **Firing rules + decider + composer = the weights.** Not fitted yet: the build phase runs rules OFF and measures RECALL on training boards (can every idea be computed and said). The fit phase sets the weights for PRECISION (said at the right moments only).
- **Overfitting is the danger.** A rule or list copied from the training examples (e.g. the his-idea type table) scores well in-sample and can fail on a user's game. Every fitted rule is judged on held-out games, never on the boards it was built from.
- **The number that matters:** of his ideas on held-out games, how many the coach says (recall), and of what it says, how much is his (precision), per register.

## Length is measured, not trimmed — yet (David 2026-12-09: "We are not ready to trim yet")

Saying every idea on its own board makes Review long: with two findings of one computer counted as two ideas when their claims differ, 10 r1 boards went from 15–28 kept facts to 42–97 (368–717 words to 887–2237). That cost is RECORDED (`audit-reports/review-length-b3.json`), not cut: no builder trims tries or adds a length bar now. The trim comes later, with these numbers, and must keep every built idea said on its board.

**Developing squares: no cap per piece, no obviously bad choices (David 2026-12-15).** When the coach lists where a piece can develop, it names every good square for that piece as choices ("Bc4, Bb5 or Be2"), never a sequence and never one square only. Left out, each read off the board: a square an enemy pawn hits or where the piece is lost, a knight on the rim, a bishop in front of its own unmoved centre pawn, and a move the engine rates clearly below the best.

## After the narrations are dialed in: his example game → the student's own recent game (David 2026-12-15 21:06: "When Danya shows example games, I want a look up of the users games to find a similar motif that we can teach from!" → 21:07 "The more recently played the game, the better the teaching moment!")
Parked until the mirror is done, not built now. The shape: his example game's motif as a computed tag (the one classifier, `detectTacticType`); the student's analysed games searched for the same tag on the same seat, newest first; a missed one leads, a found one is the "you did this" beat; no match → silence. David 21:13: the game's LARGEST SWING (the decisive winning or losing move) picks the motif, and the example from the student's own game is shown in Review behind a button — never forced. Open for David: how it is said, given the 2026-10-28 rule that the record is never read back (board only, or a spoken line too).

## Every mirrored video stays mirrored (David 2026-12-16: "Do you have a plan to strengthen the decider and composer without losing the lines from game 1?")
A mirrored video's key is a standing regression check. After every merge, re-record each mirrored video with its key (`DANYA_MIRROR_KEY`, the walk plus the try plies) and measure with `scripts/danya-gold/key-measure.py`: the same number of his sentences, 0 extras, every keyed board idea said. A sentence a change rewords leaves the key; the rewording updates the key in the same commit, and only when the new sentence is still his idea and true. Keys stay the exact labels of mirrored videos; a fitted decider is used only on videos with no key, is tested on videos it never trained on, and must reproduce each mirrored video's key from the computed facts before it is used.

## Parked: engine depth by surface — speak first, deepen while talking (David 2026-12-16)

Parked until the narrations are done, not built now. David's ruling:
- **Learn move-by-move and general teaching stay quick** (today's reads, depth 12 range).
- **"Read this position" and Q&A want depth 18**, but not a wait before speaking: on an iPhone a depth-16 read was noted at ~17 s before any word ("way too long").
- **The design:** the coach starts speaking at once with what needs no depth (what the last move did, attacked/loose pieces, the plans); depth 18 runs in the background while it talks; the VERDICTS ("equal", "costs a pawn", "the only move") come last, from the deep read. If the deep read is not done when the verdicts are due, they are held, never guessed.
- **The rule that makes it safe:** the first part may only say board facts a deeper read cannot overturn. Verdict words rest on a read deep enough to trust them (builder 16's rule) on every surface, Learn included.
- Today: read-position is one budgeted depth-10 search (`usePositionNarration.STOCKFISH_DEPTH`); chat piece questions depth 10 (`coachService` pieceOptions); `COACH_TURN_DEPTH` 14. Measure depth 18 on the phone's WASM build before setting any time limit.

## THE MISTAKE LADDER (David 2026-12-16 1:28–1:35 PM CT): a coach, not a robot — PARKED until the voice is locked (David 1:36 PM: "This coach hint build goes nowhere until we have locked in our coach's voice")

On a mistake the coach climbs a ladder of hints, built from the facts the Danya training ranks: 0 what THEIR move does and why, 1 what your move allowed (with its line), 2 what the better move would do and why (never its name), 3 where to look (his reading cue), 4 try again, 5 the answer + line only on a tap or a second miss, 6 the habit last in fixed words. The WHY rides every rung. BOTH SIDES (David 1:37 PM): the same ladder when they miss a chance their OWN move created, and when they miss a threat the OPPONENT created — one style, the seat flips the words. The composer joins rungs and facts with flow words picked by code from each fact's relation (cause / contrast / next / result), rotated. Full spec + a worked example on a real board: MISTAKE-LADDER.md.

**VIDEO 6 NOT-COMPUTED ROWS (David 2026-12-17 10:38 AM CT: "drop in non computed lines 1, two, three, six. i want all of B the new computers").** Dropped: #233 #260 #20 #313 #331 (history, a player's past, his own state). Kept and counted: the frequency rows #312 #229 #33 #30 #59 — said only with a count from data already in the repo, never invented. All of group B is built as NEW computers: move-order why, plan vs plan, a route chosen to dodge a fork, a move blocking your own rook's file, activity/urgency, every-defence-fails, a mating purpose behind a route, other-opening contrast, naming the opening a try leads into, what falls after a line ends, and what the queen does on its first move (moveFundamentals unchanged). Cross-move links (#98 #257 #343) go to the composer. Full list: video6-mindset-and-uncomputed.md (sent to David 10:36).
