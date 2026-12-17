# Brief — Fix A + B + K: one door with the persona's slots (start after the gate deletion lands)

Read: PLAN-WHY-DECIDER.md (top + Fixes A, B, C, K, T, U, Z), COACH-PERSONA.md §3–§6b. Branch danya-finish, worktree
/home/claude/wt-finish. Never main. Commit + push after each step. Lean: run only the tests you touch, one process at a time.

## Build, in order (max impact first)
1. **Slots type.** `TurnSlots` per turn kind (correction / decision / quiet / before-move / review), each slot a
   required field that holds facts or a NAMED empty reason. Learn turns: from `learnMoment`.
   - correction: theirMove · allowed (cause + line) · betterJob (held for the Hint) · habit (by mistake kind)
   - decision: why (move's job) · praise (process) · theirMove
   - quiet: plan / phase / only-move · theirMove
   - review: why per move first, then the rest (Review stays the full deep dive until David says otherwise)
2. **One deciding function** fills the slots from the facts every computer already produces. Stakes rank ONLY
   inside a slot. Everything not in a slot is held `not-in-slot` (still recorded). Say-once, seat, arrows
   (withNamedMarks) and the record's fade still apply.
3. **Route the deciders through it, Learn first:** learnTurnDoor stops choosing (its Learn-shape / phase / stale
   filters become slot rules or are deleted with their producers, G8.5), then Review (coachDecider +
   thoughtComposer). voiceService and the composer only render, one to one.
4. **K — the per-turn measure** on the `learn-turn-decision` row: slots filled/empty-with-reason, why parts present,
   words, false (engine-checked in the test).

## Proof (tests that fail on today's code)
- On 5 real mistake boards (the keyed videos + David's record via `audit-reports/.fixtures/data-drop-david.json` if
  present): every correction turn fills `allowed` with a cause + line; no turn speaks a fact outside a slot.
- Print every turn's spoken lines before/after into `audit-reports/progress-persona.txt` and stop. Do not start C.
