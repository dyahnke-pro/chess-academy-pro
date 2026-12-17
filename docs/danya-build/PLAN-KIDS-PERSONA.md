# Plan — the coach persona in the kids section (draft for David, 2026-12-17)

Same coach, same computers; a KID register on top. Kids are true beginners, so the persona keeps its shape
(their move first → what yours allowed → a hint → try again → the answer on a tap → the habit) but every part is
simpler, shorter and more concrete. Nothing here is built until David approves.

## What stays from the adult persona
- The facts are computed (G0); chess.js validates every move; the DB owns positions (kids non-negotiables 1–2, 17).
- The ladder: they try again before being shown; the answer only on a tap or a second miss.
- One cause per correction, proven on the board (shown, not explained).
- The habit, in the SAME words every time.

## What changes for kids (research: younger and novice learners need concrete, immediate, short feedback, more
## scaffolding, and worked examples; fade it as they prove the skill)
1. **Words:** no notation ever (rule 6); piece names and colours ("your horse" stays "your knight" — check with
   David); ≤ 12 words a sentence, one sentence at a time.
2. **Show, don't tell:** the cause is SHOWN first — the piece that can capture lights up, an arrow to what it takes
   — then one sentence ("Their bishop can take your queen!").
3. **Three habits only, fixed words:** "Is my piece safe?" (can they take it?), "Can I take something for free?",
   "Does my king have a way out?" — one per mistake kind (didn't check / missed a free piece / mate).
4. **No "kind of mistake" talk, no lines, no contrasts with move names** — the contrast is shown on the board
   ("this square is safe" glow), never a second move named.
5. **More scaffolding before the answer:** try again is always offered; the hint is a glow on the piece in danger or
   the piece that can capture; Show me after two tries.
6. **The question before the move** (persona §3) becomes the kid habit prompt, at most every few moves, and fades as
   they prove it — the same rule, kid words.
7. **Praise:** today's kid rule bans per-move praise (milestones only). The persona's process praise ("You checked if
   your piece was safe!") would be per-move. → David's call (see below).

## Conflicts with the kids non-negotiables — David decides
- **Rule 10: kid mode never reads or writes coach state.** The persona's memory (hold rates, the ladder's record)
  would be coach state. Proposal: a SEPARATE kid record (kid progress in Dexie, already per piece) using the same
  hold-rate maths, never shared with the adult record.
- **Rule 5: praise only on milestones.** Proposal: allow PROCESS praise ("you checked first!") at most once a
  minute, never "great move!".
- **Kid boards are hubs of mini-games and puzzles, not full games** — the ladder lives in the puzzle and guided-game
  surfaces (kidGameCoach, GuidedGamePage, the piece puzzles); sandbox games with their own rules stay as they are.

## Build order (when approved)
1. A kid renderer for the ladder and the why (kid words, show-first, no notation) — same ladder computer.
2. Wire the kid puzzles and guided games; the three fixed habits.
3. The separate kid record and the fade.
4. Audit: `audit-kid-llm-hallucination.mjs` + a new kid ladder check (no notation, ≤ 12 words, every claim true on
   the board), read by hand.
