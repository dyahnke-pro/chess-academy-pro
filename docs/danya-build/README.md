# THE DANYA VOICE BUILD — rules and state (read this first after any context reset)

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
  printed, never on a command line. DeepSeek stays (David 2026-12-07: keep the weekly
  Claude limit for coding; the Haiku test was stopped).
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
  database gets `surface: theory` — saved for the Theory tab (David: "another category").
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

## In flight
Tagger v10 on bank-full for the 8 gold videos (Mac, `gold-tags-full/`), then the
reasoner-judge grade per register.

## Next
1. v10 + reasoner judge >= 95/95 per register → tag all 438 (12 workers, caffeinate).
2. The lead checks the Alapin gold (third check), commits it; measure it held out.
3. Merge habits3/plans3/composer2; fit the "when he says what" table per register.
4. Train composer + Learn decider; held-out >= 95%. Then replay a game for David.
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

## The handover, re-measured on 8 gold games (danya-build-composer3, 2026-12-07)
Held out: KNwKz9Ssi8c + lLkqjBOGgek, never fitted on (`fit-composer.py` HELD, `--write`
fits on the other 6 only). Theory-surface ideas count in their register (David). Tools:
`gold-moves.py` (8 videos, screenFen boards, off-game analysis boards composed from their
own board), `select-study.py`, `pass-sim2.py` (simulation + `--write` of
`src/data/danya-pass.json` and the selector tables). Claims judged for 421/479 moves; the
DeepSeek balance ran out with 58 KNwKz moves unjudged (held-out = lLkqj + 10 KNwKz moves).
- REAL composer, held out, LIVE: before P .109 R .352 → after **P .138 R .473** (3.5 lines a
  move). Computed 91/180 = 51% of his held-out live ideas. REVIEW door unchanged (order,
  P .034 R .889); the selector there simulates at P .05 R .44 — not flipped.
- What changed: `danyaPass.ts` — a fact passes only when its KIND (`factKind`, id with
  squares/numbers blanked) has a training rate above tau (63 of 118 computers never match
  him and pass nothing); a try that is not the move played and hangs material at a glance is
  held; one claim one owner across computers (same group+idea+square). The locked
  top-staked exemption admitted EVERY tie at the top stake (~5 facts a move, tries share one
  cost) — now ONE fact (P .08 → .13 in simulation). Selector refit with the kind rate.
- Tries usefulness (David): `TryLine.eye` (human-model P at the student's rating, face loss,
  played) on every try; the student's rating is a REQUIRED `MoveThoughtInput.studentRating`
  (`studentRatingNow()`). Measured on his tries (training videos, 10.8k try facts): human P
  AUC .52–.53 (top bin 3.1% vs 1.6%), face loss AUC .47–.49 (does NOT separate — his named
  tries hang things as often as not), played move AUC .63 (7.7% vs 1.7%), cost .59. The
  record-outranks-rating part is not built.
- Why it stops far below .95: half his ideas are not computed; among a move's ~60 true facts
  no deterministic feature tried (computer, kind, about-the-move, novelty, stakes, human P,
  face loss, played) tells which 1–3 he voices beyond AUC ~.6–.7; judge labels ~15% noisy.

## Known open issues
- `oneRenderer` gate counts templates in statusBand / wrongTryRefutation /
  CoachGameReview (pre-existing). Pre-existing failing tests: moveThoughtFacts ×2,
  planThread ×3, outcomeSentences, captureSaidOnce, chatAnswersEveryComputer, others —
  all fixed before main.
- 7 moveThoughtFacts tests fail (habits3 owns the fix).
- `setUpChance` says "their queen is lost" where the queen escapes (26ZX 21.Ng4).
- Our opening book stops ~15 plies: "book move" / "heavy theory" ideas need deeper data.
- Learn line "Take your pawn chain apart with their own pawns" reads wrong (seat).
