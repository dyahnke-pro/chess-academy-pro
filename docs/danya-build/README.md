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


## In flight (2026-12-18 16:50 CT) — on the API credits (they expire 2026-12-19)
- **Ship-ready fixer** — `wt-finish`, branch `danya-finish`, brief `/root/apirun/brief.md`, log `/root/apirun/run.jsonl`, report `/root/apirun/REPORT.md`. Fixing the 73 content-gate failures (one-source copies, robotic wording / repeats / first person / spoken move lists, version bumps last), merging `danya-wire`, then ONE full ship-check to READY TO PUSH. Lint 0, fast gates + prod build already green. Never main — David decides.
- **Wiring agent** — `wt-wire`, branch `danya-wire`, brief `/root/apirun/brief-wire.md`, report `/root/apirun/REPORT-wire.md` ($7 batch).
- A machine restart kills both; restart them from their last commit (same briefs).

## Where the why stands
69 board causes wired into the why unit (`whyCauses.ts` → `whyUnit.ts`), reaching 67 computers. Every cause: the good move does it, the other move does not; a fixed concept; a contrast; shared guards (forcing / unsettled lines, a 2-point-plus cost the line can't show). Contested bar for board causes = the student's rating (under 1200: 4 points, 1200–1800: 3, 1800–2200: 2, above: 1.5), raised only by a red/amber `botched-conversion` record. Checked on 801 of David's real moments; every chosen cause hand-read true except one known side effect (piece-cage on …Rf6).

## The plan (David 2026-12-18)
1. Fixer green → David decides main → prod audits (Learn, Review, chat), reading the spoken lines.
2. **COMPLETENESS CHECK (owed — David: "make sure that's written down").** The list of needed computers is NOT proven complete. Patterns were drawn from samples of his ideas, matched to computers by their one-line descriptions; only the 67 "exists" rows were read in code. Not covered: the "other" buckets (1,880 tactic + 1,206 pawn-structure ideas), opening theory (2,058 — the why only says "you left the book"), space (133), and the 159 "partly" rows never code-read. The check: a large sample from every type incl. the "other" buckets, each idea matched to a named computer or named as a gap, counted; the 31 readers David's games never chose read on his positions. Run it after David's usage resets or on next month's API credits (~$10–20), not on the last of a week's data.
3. Keep wiring: the census's remaining readers (`docs/danya-build/why-cause-census.md`), accuracy before coverage — each batch re-checked on the real moments and hand-read. Open: the two "took no space" corrections without a contrast; movePurposeEngine and the puzzle board pass no last move / other lines; zugzwang (async tablebase); the …Re4 diagonal-block computer; Learn's instant wave passes no ladder.
4. Full real-game test of every cause at the end of the wiring.
5. Old failing tests to look at: whyMemory "Re4 flight square", lessonBookWhy ×2, bookMoveWhy ×2, coachFeatureService.reviewNoise (5).

## Held for David
- What the Review walk does after the "find it" card is answered (PLAN-WHY-DECIDER, HELD).
- Statistics still said in lessons and chat (`writerRegister.ts`, one value per row if you want them gone).
