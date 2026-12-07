# Build the missing computers for one KIND of Naroditsky idea

You work in your own git worktree (path given in your task), on its own branch. The repo is a React/TS chess coach app. READ FIRST, in the worktree: CLAUDE.md sections "THE FOUNDATION", "EVERY FACT KNOWS ITS BOARD, AND ONE RENDERER WRITES THE TEACHING SENTENCE", "The tools are COMPUTERS", "G0", "EVERY FIX IS A ROOT-CAUSE FIX". Skim only; do not read the whole file.

## The goal
The app's lessons (`src/services/moveThoughtFacts.ts` → `thoughtComposer.composeThought`) should compute the ideas GM Naroditsky says. We hand-labelled 5 of his games from his transcripts: `data/danya-gold-transcript/<video>.json` — 488 ideas, each with `fen` (board on screen), `noteId`, `san`, `idea` (our words), `kind`, `about` (board|try), `computedBy` (our computers that already carry it). Boards/moves per note: `/tmp/tgold/input/<video>.json` (`notes[]`: id, san, fenBefore, fenAfter, computed[] = today's facts). Ideas whose `computedBy` is empty are MISSING. Your job: make our computers produce YOUR kinds of missing ideas, on the right board, as true deterministic facts.

## Success bar
For your kinds, across the 5 games, ≥ 90% of the ideas that sit on a real board (fen not null) are produced by some computer as the SAME claim (not just the same squares). Ideas that are pure judgment no board fact can carry: list them with a one-line reason; they are excluded from the 90% only if you justify each one. ZERO false claims: every new line must be true on its own board (check with chess.js / the engine).

## How to build (rules — do not break)
- Deterministic. No LLM at runtime. Engine reads come in as data (`topLines`, `reads.before/after` in moveThoughtFacts; see `src/services/boardComputers.ts` contexts and `src/services/boardBundle.ts`). For offline grading you may compute reads with Stockfish at `/usr/games/stockfish` (python-chess is installed) and save them as test fixtures.
- Prefer extending an EXISTING computer over a new one (grep first: boardComputers.ts holds the registry `BOARD_COMPUTERS`; humanMove.ts predicts what real players pick; errorWhy / temptingRefuted / refutedAlternative / deliberation / pieceRoute / squareChoice / planThread / mastersPlanRead / openingStory / moveFundamentals / threeFacts / detectTacticType exist). A computer must be GENERAL (true on any game), never keyed to these 5 games' positions or openings.
- A NEW computer: entry in `BOARD_COMPUTERS` (+ its context type, `boardBundle.BUNDLE_ADAPTERS`), and the catalog tables that fail to compile until answered (`coachFact` catalog, `positionPicture`, `thinkingComputers.THINK_STEP`, `computerRoles`, `learnDanyaShape`). Wire it into `moveThoughtFacts.ts` so lessons read it.
- Sentences ONLY in `src/services/teachingSentence.ts` (a `render…` function); computers return data.
- Say the moves as SAN; the student is "you/your", the opponent "they/their"; never "we", never "I".
- Never quote his words (no run of 6+ of his words); never copy transcripts anywhere; transcripts stay out of the repo.
- Machine has 2 CPUs and other agents share it: run ONLY targeted tests (`npx vitest run <your test files>`), and `npm run typecheck` at most twice (once mid-way, once at the end). Never the full suite, never ship-check, never the bench.

## Deliver
1. Code + a test file per computer (real boards from the gold, positive and negative cases).
2. `scripts/danya-gold/grade-<kind>.mjs` or a vitest measure test that prints, for each of your gold ideas: idea, board, the produced line (or MISS + reason). Run it; paste the totals.
3. Commit on your branch (`git add` only your files; message ending with the two lines:
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_01WAu651RKTybKToj8aGURTD). Do NOT push, do NOT merge, do NOT touch other worktrees.
4. Final report ≤ 12 lines: per kind covered/total on boards, files changed (shared registry files listed separately so merges are easy), excluded ideas with reasons, any false lines our app says that you found.

## Shared machine (added): heavy steps take a lock
Several agents share 2 CPUs and 7 GB. Run typecheck ONLY as `flock /tmp/heavy.lock npm run typecheck`, and any vitest run over more than 3 files as `flock /tmp/heavy.lock npx vitest run …`. A typecheck killed with exit 137 is memory, not your code: wait and rerun under the lock.

## SPEED (David 2026-12-06, overrides the test/typecheck steps above)
All checks run once, when the work goes to main. While building: NO `npm run typecheck`, NO gate suites, NO other agents' tests. Run only the one or two test files of YOUR computer, and only when you need to see it work. Commit to your branch as soon as a piece works (small commits, often). The board-truth rule is unchanged: never ship a sentence you have not seen true on its board.

## THE BAR IS 95% (David 2026-12-06, overrides "≥ 90%" above)
≥ 95% of your kinds' ideas computed as the same claim. Exclusions are reviewed BY HAND by the lead: an idea may be excluded only if it is false on the board / refuted by the engine, its board truly does not exist, or it is not chess teaching at all. "Advice", "a judgement", "a try", "general", "recap", "not a board fact" are NOT exclusion reasons — those ideas are computable (tries via relation `try`, principles via triggers). List every exclusion with one line.

## NEVER LOSE WORK (David 2026-12-06)
After EVERY commit, push your branch: `git push -q origin <your-branch>` (your danya-build-* branch only — never main, never another branch). A container reset must lose nothing that was committed.
