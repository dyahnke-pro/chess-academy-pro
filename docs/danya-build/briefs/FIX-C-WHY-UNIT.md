# Brief — Fix C: the why unit (+ the ladder owns the correction, + Learn-shape table → slot rules)

Read first: PLAN-WHY-DECIDER.md (top: "THE WHY — WE DO NOT MESS IT UP", "How the why is determined"),
COACH-VOICE.md §9 (the chess why), src/services/turnSlots.ts, mistakeLadder.ts, learnTurnDoor `learnSlotOf`.
Branch danya-finish, worktree /home/claude/wt-finish. Never main. Commit + push after each step. LEAN: read only what
you need; one test process at a time (NODE_OPTIONS=--max-old-space-size=1500); typecheck with
`npx tsc -p tsconfig.app.json --noEmit`. Progress lines with Central time to audit-reports/progress-persona.txt.

## 1. The ladder owns the correction (bug)
On a correction turn the door fills its own slots and the page skips the ladder's line (`trackAStarted`), so the
ladder's words can be lost. Root fix: on a correction turn the ladder's theirMove / allowed / habit ARE the
correction slots (one producer); the door does not build a second correction. Test that fails on today's code.

## 2. The why unit — a type, not a sentence
`WhyUnit { move, cause, contrast, proof, concept }` — every field required; a turn without one records a named reason.
- **Contrast first:** correction → the move they played vs the better move; decision → the move a player at their
  rating most likely plays here (`humanMove` scoring over the existing reads), when it differs from theirs.
- **Cause = the difference between the two lines** (what is true after one and not the other), from the computers
  we have (futures `whatChanged`/`lineStory`, errorWhy, weighedMoves' refutations, tactics). Keep the ONE difference
  with the biggest stakes that is inside the line's trust (`lineTrust`). No number is ever the cause.
- **Proof = that line**, drawn on the board; the voice says only its point.
- **Concept = a fixed name** from ONE table (new: `conceptNames.ts`, built from tacticMotifs + fundamentals) — the
  same concept always in the same words; rotation (`rotateStem`) only around it.
- **Shape:** "[move] [does its job] because [cause]; [contrast move] [fails because …]." ≤ 2 sentences / 30 words.
- Fill the correction `allowed` slot (rung 1) and rung 2 (the better move's job — cause, no name) and the decision
  `why` slot with it. Each part checked by the board (cause holds on the line, contrast legal and refuted, proof legal
  to its claim); a failing part is dropped, never reworded.

## 3. Learn-shape table → plain slot rules
`learnDanyaShape.factSpeaksInLearn` still decides which lanes fill a slot; it was built from Danya's videos. Replace it
with the slot rules in turnSlots (which lanes may fill which slot, stated once), delete what it fed (G8.5). Also fix or
delete `scripts/danya-gold/m10b.ts` (imports the deleted isHisIdea).

## Proof
- The 4 real boards in mistakeLadder.boards.test + 2 decision boards (a good move with a tempting alternative): the
  contrast `it.todo` becomes a passing test; every correction/decision says cause + contrast + proof; ≤ 30 words.
- Print each turn's spoken lines BEFORE and AFTER to audit-reports/persona-why-print.txt, with the engine line under
  each why. Then stop and report: files, tests, the printed whys, anything unfinished.
