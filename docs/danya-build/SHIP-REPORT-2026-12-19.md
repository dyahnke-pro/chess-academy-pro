# danya-finish: ship-check gate report (2026-12-19)

Branch `danya-finish`, pushed to origin and not merged to main. Last commit is `808103d7`.

## Fixed (committed and pushed)

**Group 1: one source of truth** (`067b21dd`). Piece values, mate folds, null-move flips, home and central squares, the trapped rule, material and capture sums, the ledger, and the eval ladder now each come from one place. A rerun of the gate files passed 20 of 27. Typecheck is clean.

**Group A: the rest of group 1**
- `spokenMoveList`: the path in `renderInsideTry` is now said with `andList`. A stem key now joins with `,`.
- `writerRegister`: Review's correction no longer builds the error why itself. It goes through the ladder's single builder, `mistakeLadder.correctionReadFromBoard`, which takes a required `priorMove`. `namesMoves` now reads from `REVIEW_WRITER`.
- `fundamentalVocabulary`: the branch's 13 new positive fundamentals each now map to the weakness they are the other side of. The count went from 21 to 34. The test comment says where each one maps.
- `testOnlyExports` (G8.5):
  - Deleted 11 dead exports.
  - The set-aside `danyaDecider`, `danyaFiring`, `danyaSelect` and `mirrorKey` are now listed as named test tools.
  - Removed the Review's `setMirrorBoard` write, which nothing reads, and the dead mirror-key load in `walk-marks.ts`.
- `oneRenderer`: about 110 sentence templates the branch added outside the renderer moved into `teachingSentence.ts` as renderer functions. The output is the same; one agent did this. `danyaFiring` (a constraint table that is never spoken) is now in the dev class.
- `mateSaidOnce`: six producers now pass the mating move through `unmarked`.
- `boardComputers`: Review reaches `habitCues` through `moveThoughtFacts`.
- `proofStatedCeiling`: now passes.

**Rule changes on gates** (the rule changed on the branch, so the tests now follow it):
- Plan sentence: since `7c5a8505` the method's plan is said as "The plan: …", and the three method questions are no longer read out. I updated `planThread`, `gameStory.rewind` and `reviewExplore.continuity` to match.
- The explored move's "plan at work" line no longer has to come first, because importance decides the order (2026-12-03).
- No CLAUDE.md wording claimed "How do you find a plan?", so no CLAUDE.md edit was needed.

**C: wire merge** (`9bf08dd7`). Pulled `danya-wire` and resolved 4 conflicts. The wire's new cause words (computed board causes, promotion, the `job` contrast) went into the renderer's `whyCauseWords` and `whyReviewContrast`. Typecheck is clean after the merge.

**D: version bumps** (`808103d7`). Bumped `review-narration` (its fingerprint only needed regenerating), `walkthrough-gen` and `positive-half`. All three rev gates pass.

## Still failing, not fixed (out of budget)

- **`humanVoice`**: Review has 704 robotic marks against a ceiling of 3, and lessons have 345 against 10. Most are square repeats and long sentences, because a Review turn is now one long multi-fact block. Fixing this means restructuring the Review and lesson turn output.
- **`captureSaidOnce`**: 191 lines say a capture twice.
- `composerSaysOnce`, `everySurfaceSpeaks` (standing claim in flux), `humanSquares`, `marksSweep`, `learnNamesNoMoveOs11`, `chatAnswersEveryComputer`, `chatAnswersInFull`, `thinkingComputers`: all are spoken-output defects from the Danya build.
- **`oneCoachUnlocked`**: locks are over the ceiling on every surface (learn 54 vs 52 … tactics 96 vs 88). 306 computers are unwired against 264. There are 3 new filter clauses in `moveThoughtFacts.planOwnsItsClaims`, and `CoachTeachPage` calls `plyFactsForMove` directly.
- **`surfaceComposition`**: `CoachTeachPage` imports 69 computers against a ceiling of 58 (244 against 229 in total). These need the new computers routed through the one fact set, not ceilings raised.
- The renderer agent saw 10 assertions in 5 co-located tests fail on board logic: `blockade`, `breakTiming`, `kingInOpen`, `namedStructure.otherWing` and `pictureLedger`. They were not in the content-gate list and have not been checked against main.
- The version revs were bumped before group B was finished. Any later output change will trip them again and needs one more bump.

## E: full ship-check

I started one full run detached with `setsid`. It logs to `/tmp/sc.log`, which is copied to `.ship-check-log/last-run-danya-finish.log` when it exits. It has no verdict yet. Given the open gates above, it will not print READY TO PUSH. Its reuse memory makes later reruns cheaper. A machine restart kills the run.
