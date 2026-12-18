# Root-cause plan — the why and the decider (2026-12-17)

## 🔴 DECIDED 2026-12-17 14:56 (David: "Agreed. Same page."): THE BUILD NO LONGER DEPENDS ON DANYA
- The research-based persona (COACH-PERSONA.md, COACH-VOICE.md) decides what is said. Not a match to his commentary.
- The his-idea gate is DELETED at every door (learnTurnDoor, coachDecider, thoughtComposer.handedToVoice,
  voiceService) — not restructured. The slots decide (fix A). Fix D now means this deletion.
- The mirror key and the Danya-fitted composer select are SET ASIDE (not wired; mirror key kept as a test tool).
- Goals and measures: every real mistake answered; one why per correction / decision turn (cause + contrast +
  proof); false = 0; Learn < 1 s. His amount per board is a sanity reference only, never a target. The 95%-of-his-
  ideas bar is retired.
- His data stays as a RESOURCE: his tagged ideas / gold rank candidates inside a slot (O) and spot-check that our
  whys are the kind a strong player gives. Nothing he said is ever spoken.
- README + CLAUDE.md rewritten to match (old wording deleted), with step 1.

## THE WHY — WE DO NOT MESS IT UP THIS TIME (David 2026-12-17: "The why part has also been a constant struggle")
What went wrong before: the why was a sentence some computer happened to produce, picked fact by fact, filtered by
wording, checked by counting words. So:
1. **The why is a TYPE, not a sentence.** `WhyUnit { move, cause, contrast, proof }` — required fields, each a
   board-stamped fact with its own proof. A correction or decision turn without one cannot be produced (compile
   + gate), unless the door records the named reason it had none (no candidate cause on the board).
2. **Each part is checked by the board, not by words.** cause: its computer's proof holds on the line; contrast: a
   real legal move (their move / the human-model move / the tempting try), refuted by an engine line; proof: the
   line is legal and reaches the claimed result at the read's depth (lineTrust). A part that fails is dropped, never
   rephrased.
3. **The concept is named in fixed words** (the name table), so the same why sounds the same every time.
4. **Short by construction**: one cause, one contrast; the line drawn, its point spoken; fits the brief cap.
5. **Tested on real boards before anything else is built on it**: a fixed set of real mistakes (keyed videos +
   David's record) where the right why is written by hand first; the unit must match the hand why's cause and
   contrast. Tests fail on today's code.
6. **Read by a person every step** (the David-level audit): every why line printed and read against its board —
   engine on every claim, before it is called done. Numbers never replace reading.

Goal: every Learn correction and good decision says ONE why (cause + contrast + proof), every real mistake is
addressed, Review goes deep without burying the why, nothing false. Measured against: his amount per board
(1.7 / 2.4 / 1.2 by phase), his lead idea first, mistakes answered (keyed: 9/43 today), facts per Review board
(15.5 today), false = 0, Learn reply < 1 s.

### How the why is determined (research-checked 2026-12-17)
- **Pick the contrast first** — the move the student had in mind: on a correction, the move they played; on a good
  decision, the move a player at their rating most likely weighs (humanMove). (Hilton / Miller: the why answers
  "why this rather than that", and the "that" is the asker's own foil.)
- **The cause is the DIFFERENCE between the two lines** — what becomes true after one move and not the other, read
  from both engine lines (the contrastive-motif method in "Explaining Chess and Go with Discovered Motifs").
- **Among the differences, keep the one that changes the outcome most on the line** (stakes) and that the student
  could have seen (on the board within the line's trust). Miller: people select causes, they don't list them.
- **The proof is that line**; the concept is the difference's name in the fixed table.
Evidence strength, honestly: contrast, proof-by-line, causes-not-numbers, selecting few causes, explanation helps
transfer, fading — backed by studies. "Exactly one cause + one contrast", fixed concept names and the student's own
move as the contrast — reasonable inferences from that research and from coaching practice (Chernev), not tested
in chess. So the record measures it: after a why for a mistake kind, does that kind's hold rate rise in later games?

## Where it fits in the app (mapped from the code, 2026-12-17)
Computers (positionFacts, tactics, weighedMoves, futures, conceptEngine, fundamentals, plan computers …) → the board
bundle stamps each fact (board, relation, stakes, proof) → **the door** → the renderer → voiceFacts (`preferRaw`) →
voiceService → speech, with arrows/highlights from the same facts. The record (hold rates, misconception tags,
capability evidence, focus results) feeds the door and is written back by Learn's answers.
The one door (fix A) must serve every caller that decides today:
- **Learn** — CoachTeachPage → learnTurnDoor (+ the focus / Campaign owners through learnVoice channels).
- **Review** — coachFeatureService.buildReviewSegments / reviewFullData → coachDecider + thoughtComposer.
- **Lessons and walkthroughs** — moveThoughtFacts → openingGenerator, gamesCourse, useTeachWalkthrough,
  walkthroughLlmNarrator.
- **Chat** — coach/questionThought → thoughtComposer (answers fully; the door's "asked" posture).
- **How to Think** — movePurposeEngine (held from release, still served).
- **Practice / puzzles** — usePracticePosition, puzzleMethod, discussionPractice, learnFundamentalNarration,
  learnBoardTeaching, usePhaseNarration, positionFacts' cache.
After fix A, voiceService only SPEAKS (verbosity, brief cap, mute) and never decides; learnVoice keeps only the
owner channels (mission / focus / asked). The mirror key stays a test tool for the keyed videos.
The danya-build README is stale (branch name, state as of 12-07) — rewritten with step 1.

## Root causes (one sentence each)
1. **The decider picks facts, not a turn.** Every fact competes alone; nothing owns the turn's shape, so a turn
   can have ten facts and no why, or a why with no contrast.
2. **Stakes rank across ALL facts.** Stakes price the board, not the lesson, so a big engine line or a standing
   read outranks "what your move allowed" — which is why the mistake goes unanswered (9/43).
3. **At least six places decide (mapped from the code 2026-12-17).** learnTurnDoor (with learnDanyaShape
   `factSpeaksInLearn`, `factOutOfPhase`, `onSpeakableBoard`); coachDecider (hisVoice, the mirror key);
   thoughtComposer (`handedToVoice`, danyaSelect, the try cap, one-reason); and **voiceService itself filters each
   spoken sentence through hisVoice at the speaker** — so a line that passed every door can still be cut while
   being spoken, and a persona line (ladder, praise, cue) can be silenced there. No single rule can own the turn.
4. **"His idea" is judged by sentence wording.** Any reworded or new computer is held (fix in progress: by
   computer / idea kind).
5. **Facts don't know how they relate.** Cause→effect and "instead of" are not modelled, so cause and contrast
   can't be paired into one why (causeDirection is built but parked on danya-train).
6. **The contrast comes from the board, not the student.** The tempting move is the engine's idea of tempting,
   not what they played or what a player at their rating would weigh (humanMove knows this).
7. **The renderer rotates whole sentences** (concept names change) and can recite a line instead of its point.

## Fixes (each at its root)
- **A. One deciding door with slots** (fixes 1, 3). The persona's turn kinds become slots:
  - correction: [their move's job] [what your move allowed: cause + line] [the better move's job, no name — held
    for the Hint] [the habit by mistake kind]
  - decision: [the why unit for their move] [process praise]
  - quiet: [their plan / phase] or nothing
  - Review: the why unit per move first, then the deep dive.
  The decider fills slots; everything else is held as `not-in-slot` (still computed, still recorded). learnTurnDoor
  and the composer stop deciding — they render what the door hands them, one to one (existing gate).
- **B. Stakes rank inside a slot only** (fixes 2). A required slot with a candidate is always filled.
- **C. The why unit** (fixes 5, 6): move + one cause + one contrast + one proving line, built from fact relations
  (bring causeDirection over). Contrast = the move they played (correction) or the move a player at their rating
  most likely weighs (humanMove) (decision). Plan step joins it when the plan computer says the move serves the plan.
- **D. Structural his-idea gate** (fixes 4) — in progress with the builder.
- **E. Renderer** (fixes 7): one fixed name per concept (table from tacticMotifs + fundamentals); rotation only
  around it; a line is drawn on the board, the voice says its point; a number is never the cause.
- **F. Memory**: the slot's depth by hold rate (fade); ladder outcomes written back (queued).
- **G. Learn speed**: the why unit's proof read during the opponent's reply / cached, so it is ready < 1 s.

- **H. "Why does this work?" — about the right move** (missing item 5). After a found answer or a shown one, the coach
  may ask the student to name the reason, with the why unit's cause as the check (a typed answer or a tap on the
  board's squares, never multiple-choice cards). Research: self-explanation of the correct example helps; asking
  them to defend their own wrong move does not.
- **I. Review asks the student first, in words** (missing item 6). "Where did it turn?" (on the board, built) and
  "what was your plan?" as a typed or spoken answer, graded against the plan computers before the coach shows its own.
- **J. One read of the whole position** (missing item 7). A computer that weighs both sides' imbalances (material,
  structure, king safety, development, space, the minor pieces, files, weak squares) from the existing reads and says
  which side each favours and what the position is about — the plan slot and the quiet turn speak from it.
- **K. A per-turn measure of the why** (missing item 9). Every correction and decision turn records: cause present,
  contrast present, proof present, words, concept named, anything false (no "his idea" field — Danya is not the benchmark, David 2026-12-18). Gate + audit contract on the row.

## The missing items, and where each is fixed
1. The why unit itself → C (built in the door, A).
2. A contrast from the student (their move; the move a player at their rating weighs via humanMove; what they played
   here before) → C.
3. One fixed name per concept → E.
4. The move tied to the plan → C (plan step joins the unit) + J.
5. "Why does this work?" about the right move → H.
6. Review asks first, in words → I.
7. One read of the whole position → J.
8. Ladder outcomes written back to the record → F.
9. A per-turn measure of the why → K.
10. A fast proof for Learn → G.

## Also missing from the build (added 2026-12-17 14:50)
- **L. The rung-3 cue computer** — picks the KIND of the answer move (a check, a capture, a loose piece, a square their
  move stopped guarding) without naming it. Needs its own tests: never a square or piece that gives the answer away.
- **M. The voice families as computers** — "what does their move stop guarding?" (the drawback) and "is there
  something stronger than defending?" (the counterthreat: an engine compare of answering vs ignoring the threat).
- **N. The mistake-kind classifier is measured** — didn't check / didn't know / miscalculated / wrong order checked by
  hand on real mistakes before it picks the habit; a wrong kind teaches the wrong habit.
- **O. Where his teaching feeds in** — his tagged ideas (18K, the topic axis) and gold (function axis) decide which
  candidates fill a slot; the trained scorer ranks inside a slot only, never overrides the slots.
- **P. One coach, every surface** — the slots and the why unit also drive chat answers, the lessons, the puzzle
  wrong-try reader and How to Think; Play stays silent; the Openings tab and /kid are untouched.
- **Q. The brief setting** — the why unit must fit the brief cap (2 sentences / 30 words): cause + contrast, proof drawn.
- **R. A correction test set** — real boards with the played move's cost read (engine reads next week); until then
  the keyed videos and David's record. Acceptance: every real mistake answered, false = 0, his amount per board.
- **S. Ship safety** — merged branch typechecks and passes ship-check (never confirmed yet); main only when David says;
  one TTS clip-cache bill expected when the wording changes.

## Review of the whole plan against the persona, the voice and the locked rules (2026-12-17 14:55)
Gaps found and added:
- **T. Two persona slots were missing.** (a) **Before the move:** the process cue (persona §3) is a slot the door
  owns, gated by the threat-check record and the shared ask spacing. (b) **Turning point:** the only-move moment
  ("slow down") belongs with plan / phase in the quiet-turn slot.
- **U. The opponent's move keeps its required job** (locked rule) — on every turn kind, not only corrections.
- **V. Best vs practical.** Persona §1: where the engine's best and the move a human can find differ, teach both.
  humanMove gives the practical move at their rating; the why unit may carry it as the contrast.
- **W. Think out loud.** The heart-of-app routine (what their move changed → the choices they'd weigh and why each
  falls short → "not yet, first this" → the line → the habit) is the ORDER of the correction and decision slots;
  the why unit's contrast IS the "choices you'd weigh" step.
- **X. Wait time** (voice family 5): "take your time" is said only when the record shows fast moves cost them
  (the move-time on the record), never by default.
- **Y. The rest of memory §6b** — process praise only on skills not yet green; Review opens on the slip kind the
  record shows most; the cue comes sooner on red concepts and unasked when that kind is red across games.
- **Z. Say-once, arrows and the seat survive the slots** — a slot fact already said this game is held; every move a
  spoken line names gets its arrow, every square its highlight (withNamedMarks); you/they from the student's seat.
- **The focus and the Campaign.** The ladder is the focus's own pause at rungs 0–1 (Try again / Show me, unchanged);
  at rungs 2–3 nothing pauses — rungs 0–1 are spoken after the move and the rest waits for the Hint tap. A Campaign
  game still speaks only its mission lines. The focus clue and mission lines stay fixed words.
- **Measures** — add his topic MIX per phase (the tags' axis) to the goal measures; held-out videos stay fenced from
  every fit and every tuning.

Locked rules this plan changes (each to be rewritten in CLAUDE.md, old wording deleted — the persona needs it, per
David 2026-12-17 "any rule change that needs to be made to fit the persona can be changed"):
1. **"Importance decides what is said first" (12-03)** → the turn's slots decide WHAT is said and the persona's order
   on a correction (their move, what yours allowed, then the rest); importance orders candidates inside a slot and
   orders decision / Review turns.
2. **"Only the ideas he would say are handed over" / the fitted bar** → his ideas decide which candidates fill a slot
   (O); a slot is never empty for want of "his" wording.
3. **G4.5 no caps** — a slot is selection by the persona, not a count cap; Review's depth waits on David's answer.
4. **LEARN SPEAKS ON A MOMENT / LEARN FOCUS** — updated for the process cue and the ladder (piece 5b already did
   part of this).
Also: the danya-build README updated with every step; one builder at a time (data costs).

## Order
1. D (running) → 2. A + B + T + U + Z (one door, all slots, say-once/arrows/seat kept) + K (measure from day one) → 3. C (why unit) → 4. E (renderer) →
5. J (whole-position read) + M + L (cue and voice computers, N checked first) → 6. F + Y (memory) →
7. H + I + X (questions, wait time) → 8. G (speed) → 9. P (every surface) → 10. S (ship-check, then David).
Each step: test on real boards that fails before; then the keyed walk (mistakes answered, facts per board, his
lead, false), and print the turns.

## Open question for David
Review is the deep dive (bar 0, every job). Keep every fact spoken in Review, or speak the why unit first and put
the rest behind a "more" tap?

## HELD 2026-12-17 23:07 CT (David: "Hold the last decision. Don't like changing things mid run."): what the Review walk does after the "find it" card is answered (hand-walk flag R6). Suggested at 22:55: move on to the game's next move. Not decided, not built — revisit after this build.
