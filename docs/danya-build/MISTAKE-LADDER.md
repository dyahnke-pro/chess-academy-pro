# The mistake ladder — how the coach answers a mistake (David 2026-12-16)

**PARKED** (David 2026-12-16 1:36 PM CT): nothing here is built until the coach's voice is locked. Voice training is the focus.

David, 1:28–1:35 PM CT: "I want the coach to guide the user to finding the right answer by saying what the better move does and how to find it … we need a coach, not a robot … use the words we are training into the coach to guide the user to the right answer and to help them read the board properly." → "The why is the most important thing to say." → "Sharpen by adding also what your opponent's move does, not just yours." → "Write it up."

## The idea

A mistake is a teaching moment, not a verdict. The coach does not hand over the answer. It climbs a ladder of hints. Every rung is a computed fact, and the Danya training picks which fact goes on each rung: the thing he would point at on that board. Every rung carries its **why**. The composer joins the rungs with flow words ("so", "but", "which means", "and then"), chosen by code from how each fact relates to the one before it (cause, contrast, next step) and rotated so they never repeat. There is no language model in the loop.

## The rungs

0. **What their move does** — the opponent's last move and its point, with the why. (David's sharpening: read their move before your own.)
1. **What your move allowed** — the consequence, with the line that proves it. No answer.
2. **What the better move would do** — its job and its why, never its name.
3. **Where to look** — the reading cue, the board fact he would point at, so the user finds it themselves.
4. **Try again** — the user takes the move back and plays.
5. **The answer and its line** — only on a tap, or after a second miss.
6. **The habit** — last, in fixed words every time, so it sticks.

Rungs 0–1 come proactively, because tutoring research favours help before the student asks. Rungs 2, 3 and 5 are the user's tap. A beginner can never jump straight to the answer without trying, because research ties jumping to the answer to lower learning gains, most of all for weaker players.

This fits rules that already exist: Learn never names the better move unasked; the focus rungs (pause, clue, try again, Show me) stay; the habit is said last in fixed words.

## Worked example (video 3's game, student Black, real board)

Board: `r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23`. White plays **Ng5**. The student answers **…Re4?**

Engine, depth 18, Black's view:
- …g6 +5.56 (best)
- …Qxe1 +5.50
- …Rxe1 +5.30
- …Kf8 +3.48
- …f5 +3.30
- …Re4 +1.54 (Nxe4 dxe4 Qxe4 leaves Black only +1.36)

So …Re4 throws away about four pawns.

What the coach says (wording is a draft; the facts are computed):

0. "Their Ng5 is not just a jump: it joins their queen on b1 against h7, so they threaten Qxh7+ …Kf8 Qh8#."
1. "But …Re4 doesn't meet it: Nxe4 takes the rook, and after …dxe4 Qxe4 most of your lead is gone."
2. "There's a calm move that shuts the mate down and keeps you winning easily, so you don't need anything fancy."
3. "Trace the line from their queen on b1 to h7: one of your pawns can step onto it."
4. (Try again.)
5. "…g6, which blocks the b1–h7 diagonal, so Qxh7 is no longer possible and you stay more than five pawns up."
6. "Before every move, ask what their last move threatens."

## Both sides (David 2026-12-16 1:37 PM CT)

"I want the coach to be able to teach from both sides. If the user misses a threat that they have created and if they miss a threat that the opponent has created. It's the same style of teaching but from the other side."

The same ladder, two directions:
- **They missed their own chance** — a threat or tactic their own pieces set up and they walked past it. Rung 0 becomes "what your last move set up, and why"; rung 1 "what your move let slip"; rung 2 "there's a move that cashes in on it"; rung 3 the cue ("look at what your rook and bishop are both aiming at").
- **They missed the opponent's threat** — the worked example above. Rung 0 "what their move threatens, and why"; rung 1 "what your move allowed".

One composer, one style, the seat flips the words ("your" / "their"). Every rung keeps its why. Parked with the rest of the ladder until the voice is locked.

## Sound like him (David 2026-12-16 1:39 PM CT)

"Be mindful of how Danya speaks when he is teaching through the speed runs." When the ladder is built, study how he walks a viewer to a move in the mirrored videos — what he names first, when he asks, how he points, how much he gives before the answer — and shape the rungs' order and wording to match, in our own words (never his sentences). The mirror keys of the finished videos are the data for it.

## What needs building

1. **The ladder:** rungs 0–6 on the Learn mistake moment, Play's answer to a tap, and the puzzle family, one composer for all of them.
2. **The rung-2 sentence:** the better move's *job* and why, worded without its name.
3. **The rung-3 cue:** the reading fact he would point at — the decider's Danya ranking, restricted to facts that lead to the answer without naming it.
4. **Flow words in the composer:** each fact carries its relation to the one before it (cause / contrast / next / result); the composer picks and rotates the joining word.
5. **The opponent's-move rung on every mistake:** "their move does X, because Y" before "your move allowed Z".

Measure: on each mirrored video's mistakes, read every rung against the board (true, has its why, never names the answer before rung 5). Count mistakes where rungs 0–3 lead to the engine's move.
