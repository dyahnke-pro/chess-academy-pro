# THE COACH BUILD — rules and state (read this first after any context reset)

Branch: `danya-finish` (never main until David says). This file is the build's memory.
Update it in the same commit as the work. If something here disagrees with a chat summary,
THIS FILE wins.

## The goal (David 2026-12-17/18)
The coach is the research-based persona in `COACH-PERSONA.md` (when it speaks, what it
teaches) and `COACH-VOICE.md` (how it sounds): Stockfish's verdicts, said the way a great
coach explains them, computed deterministically with no LLM at runtime. The why (cause +
contrast + proof + a fixed concept name) is the most important part (`PLAN-WHY-DECIDER.md`).
One coach on every surface.

🔴 **DANYA IS NOT THE BENCHMARK (David 2026-12-18: "Danya is no longer our bench mark").**
This build began on 2026-12-06 as a mirror of GM Naroditsky; that goal is deleted. **He is our GUIDE (David 2026-12-18: "Danya is our guide. We will follow him to success"):** his voice is the coach's style and his reasons show what to build — but nothing grades the coach against him. His
transcripts, gold, tags and the table are a RESOURCE: a checklist of possible reasons and a
place for spot checks. Nothing is fitted to him, gated on him, ordered or rate-matched by
him, or graded against him. The rules below that are about building his gold are kept only
for where that data lives and how it was made.

## Rules for the Danya data (David, 2026-12-06 — the data only, not a bar)
- **WORD BY WORD (David 2026-12-07).** Gold is built and checked over his FULL original
  captions, cut into ~30-word pieces; every piece is accounted for (its gold ideas, or one
  allowed no-teaching reason) and the lead reads every no-teaching piece. Tool:
  `scripts/danya-gold/build-ledger.py`.
  The tagger for the table is graded against gold built this way.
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
- Engine reads of every bank position (for the table): `scripts/danya-gold/bank-reads.py`
  → `/tmp/bankreads/reads.jsonl` (16,652 positions, depth 14, MultiPV 5, resumable).


## In flight — none (2026-12-18 19:50 CT, API credits used up)
- `danya-finish`: the fixer's gate fixes; NOT green. Still red: humanVoice (Review 704 / lesson 345 robotic marks — a Review turn is one long fact block, needs restructuring), captureSaidOnce (191), composer/surface/marks/chat gates, oneCoachUnlocked / surfaceComposition (new computers wired straight into CoachTeachPage), 5 co-located board tests unchecked vs main; rev bumps need one more after. Full list: `SHIP-REPORT-2026-12-19.md`.
- `danya-wire` (5b963e07): wiring rounds 7–8 — NOT yet merged into `danya-finish`.
- Next session: merge `danya-wire`, the Review/lesson wording restructure, then ship-check alone.

## Where the why stands
69 board causes wired into the why unit (`whyCauses.ts` → `whyUnit.ts`), reaching 67 computers. Every cause: the good move does it, the other move does not; a fixed concept; a contrast; shared guards (forcing / unsettled lines, a 2-point-plus cost the line can't show). Contested bar for board causes = the student's rating (under 1200: 4 points, 1200–1800: 3, 1800–2200: 2, above: 1.5), raised only by a red/amber `botched-conversion` record. Checked on 801 of David's real moments; every chosen cause hand-read true except one known side effect (piece-cage on …Rf6).

## The plan (David 2026-12-18)
1. Fixer green → David decides main → prod audits (Learn, Review, chat), reading the spoken lines.
2. **COMPLETENESS CHECK (owed — David: "make sure that's written down").** The list of needed computers is NOT proven complete. Patterns were drawn from samples of his ideas, matched to computers by their one-line descriptions; only the 67 "exists" rows were read in code. Not covered: the "other" buckets (1,880 tactic + 1,206 pawn-structure ideas), opening theory (2,058 — the why only says "you left the book"), space (133), and the 159 "partly" rows never code-read. The check: a large sample from every type incl. the "other" buckets, each idea matched to a named computer or named as a gap, counted; the 31 readers David's games never chose read on his positions. Run it after David's usage resets or on next month's API credits (~$10–20), not on the last of a week's data.
3. Keep wiring: the census's remaining readers (`docs/danya-build/why-cause-census.md`), accuracy before coverage — each batch re-checked on the real moments and hand-read. Open: the two "took no space" corrections without a contrast; movePurposeEngine and the puzzle board pass no last move / other lines; zugzwang (async tablebase); the …Re4 diagonal-block computer; Learn's instant wave passes no ladder.
4. Full real-game test of every cause at the end of the wiring.
5. Old failing tests to look at: whyMemory "Re4 flight square", lessonBookWhy ×2, bookMoveWhy ×2, coachFeatureService.reviewNoise (5).

## Next build: the voice of Stockfish (David 2026-12-18 21:00–21:24)
The coach is the voice of Stockfish: the engine decides what happens, the computers name it, the user's moves are what the story is about.
1. **Every judgment checks against Stockfish** (foundation). Descriptions (isolated, open file, a pin) are board-true; judgments (weak, trapped, well placed, stops their plan, why a move is good) are spoken only when the position's ONE shared engine read (top lines) confirms them; a read too shallow or split leaves it a description or silent.
2. **The goal comes from the engine's lines.** Run the existing board computers along the top lines (~8–10 moves); what they agree on — the break played, the square reached, the target hit, the king attacked — is the goal; no agreement, no goal. Both sides' goals and the race between them. The opening also names the theory from the master games.
3. **The story follows the goal as it shifts** (chess adapts, the code adapts): a new goal when two reads in a row or most top lines agree on it, said as the next beat with its cause from the board ("their h3 took g4, so the knight goes to d7"). Each move is a step, preparation, an answer to their counter, or a detour (the user leaving the plot = the correction). Move order from the engine: the goal move now vs after the preparation.
4. Only what the computers can name in players' words is told; an untellable engine step stays silent.
   **The story is not spoken FOR the user (David 2026-12-18 21:27): "we wait for them to walk the path and then guide them how to find the storyline again when they lose it."** Learn: says no part of the plot ahead — the only words before a move are the persona's one process question at a real decision (fixed words, no threat, piece or square, red/grey threat-check record only, at most once every three moves) and the focus's ask; a decision found still gets its credit; when a move leaves the plot, the coach says what that move changed and the question that finds the thread again — the mistake ladder's rungs (how to find it — never the goal move itself, Learn names no move unasked). Review: the whole story told after the game, the deep dive. Lessons / Watch: told, because the user asked to be shown.
**The opening story is worked out, not recited (David 2026-12-18 21:30):** he calculates the theory from the board (why …dxc6 takes away from the centre, what h3 is for, why …Nf6 before …e5) — so before a move in the opening the coach THINKS OUT LOUD the reasoning that finds the move, computed from the position and checked against the engine; the master games and the database only confirm the reasoning lands on real theory, they are not what is spoken.
   **In the middlegame the goal is usually a pawn break (David 2026-12-18 21:32):** the story is built around each side's break — which break the engine's lines play, the pieces it needs, the preparation, their break against yours (the race), and the moves that stop the other side's. Where no break is available, the goal is the piece route toward one or the attack on the king.
**THE PRESSURE SENSOR — the foundation under the target and the story (David 2026-12-18 21:35–21:40).** One shared 64-square map per position, read by every computer (no private counts). For each square, both sides' piece PATHS: ending on it now (full weight), running through it (x-ray / battery; more when the piece in the way is your own), reaching it in one or two moves (less, by moves) — the more paths that end on or intersect a square, the higher its pressure; cheaper pieces count more; netted per side; the fight settled by the exchange count, not the raw count. PINS are accounted for: pinned to the king → off-line paths count zero (it still gives check); pinned to a bigger piece → its paths cost what it would lose; the pinner's path runs through to the piece behind; a piece tied to a square counts like a pin; a path counts only if the piece can use it. Read with the existing pin finder, target selector and siege reader (one source). Run along the engine's top lines it shows pressure CONVERGING: the target (where your paths pile up and the lines win it or tie defenders down; proved by letting them defend it once more and re-reading), the key squares, whether the break square is ready, king danger. PINS ARE STORY: set up → built on → paid off or escaped (and the pin prevented, e.g. h3 against …Bg4). EACH OPENING HAS ITS OWN PRESSURE POINTS: computed by averaging the map over the master games at the opening's settled position (Sicilian d4/d5, Rossolimo d4/e5, Italian f7/d4…) — the coach frames the opening by them and reasons each move by what it does to them; the user's own games in that opening show where they keep losing that fight (steers teaching, never read back).
**THE BLIND SPOT IS POINTED OUT (David 2026-12-18 21:43: "if they keep losing from the same pressure then they have a blind spot and it needs to be pointed out. while keeping it in the confines of the story. we dont say it all the time. but its unique and shows the coach is actively involved in your history").** REPLACES the 2026-10-28 "the record is never read back" rule, narrowly — the change lands in CLAUDE.md and the `coachNoRecall` gate in the same commit as the build (they still enforce the old rule today). The line exists only when the pressure map shows the user lost the SAME pressure point (same opening, same square) in their own past games (a real repeat, not one game); it is said inside the story, concretely (that game, that square), before the move as a cue that names no move; only when THE STORY reaches it — the current goal, the target, or the break in this game's plot is that same pressure point (David 21:48: "it needs to relate to the story"); not whenever the square happens to be attacked. Every game the plot leads there, as often as it does (David 21:45: "we should be teaching something each game"); never on a game where it is not in play, and it fades by the hold rate like every skill (red: the full line with the past game; amber: a short cue; green: silent); and when they hold the square this time, the coach says that too. Generic recall ("you keep doing this") stays deleted.
**The story rides the conditions already built (David 21:47: "we already have this built. its tied to the record. but it needs to relate to the story").** No new timing system: the story's beats (the goal named, a step, the guide back, the blind spot, the payoff) are facts through the ONE door like every other line, so the existing record-tied conditions — the hold-rate fade, importance/contested, need, say-once, the clock and streak reads, what else is live this turn — decide when each beat speaks. What is new is that those conditions read the STORY: a beat is weighed by what it does to the goal (a step toward it, a threat to it, the moment it lands), and the record's conditions are phrased as part of the plot, not as a separate aside.
**THE REMATCH (David 2026-12-18 21:50).** In Learn, when the record says a recent loss still needs work (its blind spot red or amber, the turning point in the opening or early middlegame), the coach plays the moves the user's past opponent played while the user repeats their own; any other move → normal play and the story goes on. Not announced: when the user reaches that same position (matched by position, transpositions count), the coach points it out — "you had this exact position against <opponent> last week" — inside the story, and asks for the plan, naming no move. Found → the payoff; missed again → the ladder, with that game as the reference. Strength stays the game's one number (the past opponent's moves only for the shared opening); Play stays silent.
**THE PERSONAL LESSON IS PLAYED, NOT DRILLED (David 2026-12-18 21:58: "i would prefer getting to the pressure points from playing openings, real games … mid opening? the coach could auto play a couple of moves to set up the opening that it will teach from").** Custom Lesson gets a played form: the coach auto-plays the opening up to a mid-opening position a few moves before the pressure point is decided — thinking out loud as it goes (the story set up, the pressure points named) — then hands the board over and the user plays it out against the coach, the story guiding them. The start position comes from the user's own lost game (the move before they lost the square) or, with no such game, the master games' settled position of that opening; as the hold rate improves the start moves earlier (more of the opening for them to find). The rematch is this lesson's natural end. Drills of their own positions stay available, not the default. **One story through all three phases (David 21:59):** the same played lesson follows the game on — the opening's pressure points, then the middlegame's break and target, then the ENDGAME TECHNIQUE the structure leads to (the passed pawn the break created, the rook ending the trades reach). When the game reaches an ending the coach teaches its technique in the story ("this is why we fought for d5: the passed pawn"). An endgame lesson can also be set up the same way: the coach auto-plays into the ending from the user's own game where they misplayed it, or from a real master game of the same variation carried into its ending (the existing endgame-layer rule: never an invented ending), then hands over for the technique.
5. Check against his ideas (e.g. PACqm__Sne8, 96 ideas): does the story name his goal at about his moment — a guide, not a grader.

## Held for David
- What the Review walk does after the "find it" card is answered (PLAN-WHY-DECIDER, HELD).
- Statistics still said in lessons and chat (`writerRegister.ts`, one value per row if you want them gone).
