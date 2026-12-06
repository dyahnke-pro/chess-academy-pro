# WO-DANYA-SHAPE — the coach teaches what he teaches, computed (David 2026-12-06)

Locked with David over the 2026-12-06 session. Nothing here is optional; every
step is gated on the one before it. Branch: `claude/danya-decision-test`
(nothing on `main` until David has reviewed the first game).

## 0. What David asked for, in his words

- "that to me does not sound like danya" / "not liking the current narrations"
- "we also need to remove the narrations that dont sound like him. so pretty much
  everything we said needs to be replaced with his questions, their idea, how to
  stop it format"
- Never name the student's next move. "it should provide hints that lead you to
  that move" → "the facts around what you should play are enough to lead someone
  to find the right move. like danya does". So: their idea + the facts; no
  "find the move" line, no named stop.
- Their queen walked back (2…Qxd5 3.Nc3 Qd8): "point out this queen move … and
  what can be done to take advantage of it" → agreed: NOT called a mistake (the
  engine says −0.72 vs −0.60 best); the coach names the time it cost and how to
  use it.
- "we need to go game by game and 'upload' these ideas … all of his speed run
  games downloaded with full transcripts tied to exact FENs"
- "then you need to go game by game and 'teach' our coach what to say in each
  game/position"
- "we also need to separate the play from review. so that our review sections
  dives in deeper and follows the same teaching ideas that he does"
- "all of these teachings need to be able to be calculated by computers. so if
  a computer is missing it needs to be built, if we just need to tweak a
  computer, lets do that instead of rebuilding"
- "once you think you have the first game on lock, play it and review it in our
  app and show me the narrations move by move. once im confident its correct,
  we can spin up agents to knock it out quicker"
- Cadence: his pace measured at ~180 wpm overall / ~230 inside a run of talk
  (19 transcripts); ours 163 wpm at 1.0. Default set to 1.15, slider 0.05 steps.

## 1. Done on the branch (2026-12-06)

| what | where | proof |
|---|---|---|
| Learn speaks only lanes in his shape (their idea, how to meet it, danger, a real mistake, a tactic, the name, the phase); ~45 lanes HELD, never deleted (Review and chat still say them) | `src/services/learnDanyaShape.ts` (a `Record` over every lane), read in `learnTurnDoor.decideTurn` | `learnDanyaShape.test.ts` |
| A fact about a board that is gone is never said (the root of "their counterplay is d5" after d5, "e6 hits your d5 pawn" after Qxd5, "threatens to win a queen" after Qd8) | `decideTurn`'s `boards` (REQUIRED on `coachTurn`'s learn request), `ABOUT_A_PLAYED_MOVE` | `learnDanyaShape.test.ts` stale-board case |
| Their idea as his question: "What's their next move? Bg4, to pin your knight on f3." No hint line, no named stop | `teachingSentence.renderTheirIdea`, used by `prophylaxis.prophylaxisIdea` | `prophylaxis.test.ts`, `prophylaxisHeld.test.ts` |
| Free tempo: a piece walked back home ("Their queen went all the way back home: two queen moves … Use the time: develop and castle.") | `tempoCount` back-home case, worded by `teachingSentence.renderTempo` | `tempoCount.backHome.test.ts` |
| Pre-game line in one breath | `focusRotation.pregameLine` | `focusRotation.test.ts` |
| Voice 1.15x default, slider 0.05 steps; untouched 1.0 reads as 1.15 | `voiceSpeed.ts` | `voiceSpeed.test.ts` |
| Instant Review from Learn's reads; door reopened; named moves arrowed / squares lit | earlier commits on the branch | their tests |

Known pre-existing failures on the branch (fail on 6ae55445 too, not ours):
`captureSaidOnce`, `chatAnswersEveryComputer`, `humanSquares`, `marksSweep`,
`moveThoughtFacts` ×2, `oneNullMove`, `onePlanSentence`, `oneRenderer`
(statusBand / wrongTryRefutation / CoachGameReview), `proofStatedCeiling`,
`reviewExplore.continuity`, `gamesCourse`, `groundedAnswer`, `openingStory`,
`decisiveReason colleG6`. `decisionRows.baseline` must be regenerated after the
shape change (intended). Fix all before `main`.

## 2. The corpus (where everything lives)

- **427** speedrun videos on his channel (`yt-dlp --flat-playlist` of
  `@DanielNaroditskyGM/videos`, titles with "speedrun"/"speed run").
- **370** are in the BANK: `data/video-narration/<id>.json` at git `09120f6`
  (gitignored since; recover with `git fetch --depth=1 origin
  09120f6558ba1f2f1d528dd0857facbdee706a3c && git archive 09120f6… data/video-narration
  | tar -x -C /tmp/bank`). Each beat: `{ ply, t, fen, line, said }` — the board
  read off the video pixels, the raw caption. 438 banked videos in all (69 not
  titled speedrun).
- **57 missing**: list in this session's `/tmp/missing_ids.txt`; David downloads
  on his Mac (360p + `.en.vtt`) into `~/danya-missing`, then copies to Drive:
  **My Drive › ChessAcademyPro › danya-speedrun** (where the transcripts already
  are, by video id). Then the board is read off each video with
  `scripts/video-align/` (detect_board → scan_video → track) to add them to the
  bank.
- **Transcripts are REFERENCE ONLY.** Never quoted, never shipped, never
  committed (CLAUDE.md plagiarism guard). Ideas are written in our words.

### A second source: Nimzowitsch, *My System* (1930)

David uploaded the scan 2026-12-06 ("this might also help"). Public domain in
the US (1930 + 95 years). OCR'd to `data/sources/nimzowitsch/page-<n>.txt`
(gitignored; `/tmp/ocr.sh` re-runs it from the upload). REFERENCE ONLY: it
defines what a computer checks — the pawn chain attacked at its base, the
blockade, prophylaxis, overprotection, open files and the seventh rank, the
elastic centre — never a line the coach speaks. The first game is his own
opening (the Nimzowitsch French), and Danya's point 6 (take the base of the
chain first) is his chain rule.

## 3. Play vs Review (the split)

`node scripts/bench/play-review-split.mjs /tmp/bank/data/video-narration` →
`audit-reports/danya-split/{play,review}.jsonl` (gitignored).
Rule: the game ends at the beat that reaches the deepest ply; every beat after
is his review walk ("let's quickly go over the game"). Rewinds inside the game
stay PLAY.

Measured: 438 videos · PLAY 16,711 beats (914k words) · REVIEW 4,566 beats
(288k words) · 328 videos have a review.

- **Learn = his PLAY register**: his question, their idea, the facts that lead
  to the move, the order of moves, danger, the habit.
- **Review = his REVIEW register**: deeper — the opening's history and ideas,
  the alternatives and why they fail, lines played out, "who can find the mate",
  the plan beyond the book. Review must follow HIS review, idea for idea.

## 4. The measure (do we calculate it, do we say it)

For every idea he states, on its exact board (the CLAUDE.md benchmark rule —
never word-for-word):

1. DO WE CALCULATE IT? (some computer produces it from the board)
2. DO WE SAY IT? (it reaches a spoken line on that surface)

Every "no" gets its reason: no computer · computer wrong on this board ·
computed and the decider drops it · held by a gate/say-once · nothing reads it.
Grouped → the build order. **Tweak or wire before building.**

Tools: `scripts/bench/danya-reads.mjs` (engine reads, sharded, resumable) and
`src/services/danyaBench.measure.test.ts` (built vs said per idea). The bench
only ever measured PLAY notes (7,583, reads cached for ~700). Running now:
full reads into `audit-reports/.fixtures/danya-bench-full` (3 shards, ~75 min).
REVIEW needs the bench tweaked to read beats by board (fen), not by the move
just played.

## 5. Teaching the coach — the opening-idea record

Each of his teaching points becomes a record:

```
{ opening (family/variation), register: 'play' | 'review',
  trigger: <a computer + condition on the board>,   // WHEN — computed (G0)
  idea: <our words>,                                  // WHAT — from his teaching
  computer: <the computer that proves it>, source: 'yt:<id>@<t>' }
```

Loaded once the opening is named; each trigger checked every move; the idea
speaks only when its computer proves it on the live board. A point no computer
can prove is a BUILD item, never a hand-typed line.

## 6. The first game — French Advance, Nimzowitsch (6si_sctYAS0)

1.e4 e6 2.d4 d5 3.e5 c5 4.Nf3 Nc6 5.Bd3 c4 6.Be2 b5 7.b3 Qb6 8.a4 Ba6 9.axb5
Bxb5 10.bxc4 Bxc4 11.Bxc4 dxc4 12.O-O f6 13.exf6 Nxf6 14.Re1 Kf7 15.Ng5+ Ke7
16.Rxe6+ Kd7 17.d5 Rc8 18.dxc6+ Kc7 19.Bf4+ Bd6 20.Qxd6#

His 12 PLAY points (timestamps) and our first walk on the branch (2026-12-06):

| # | his point | ours | computer (guess — confirm by the bench) |
|---|---|---|---|
| 1 | 4.Nf3 (1:45): the Nimzowitsch — skip c3, develop, let them break the chain | named only | opening identity: the system's plan |
| 2 | 5.Bd3 (3:08): not Bb5 (paper tiger, …Bd7); behind the d-pawn, Greek gift ready | ✗ "check your pieces" | squareChoice / temptingRefuted (Bb5) — tweak |
| 3 | 5…c4 6.Be2 (3:50): c4 kicks the bishop but took the pressure off d4; closed centre → a piece may move twice | ✗ | theirMoveCost / gap — tweak |
| 4 | 6…b5 7.b3 (4:30): pawns pushed with no pieces behind; hit c4 and b5 together (b3, a4) | ✗ "b5 frees the bishop" | pawnBreak / chain attack — tweak or BUILD (two-pawn lever) |
| 5 | 8.a4 (5:30): urgent — …a6 fails to axb5 hitting a8; after …Bb7 a4 loses bite | ✗ silent | timing — tweak |
| 6 | 9.axb5 (6:53): take the BASE of the chain first, then bxc4 → weak c4 | ✗ "overloaded defender" (junk) | pawnBreak base rule — BUILD |
| 7 | 11…dxc4 (7:34): c4 a permanent weakness; plan O-O, c3, Nbd2 → win c4 | ✗ | structureJudgement / planSteps — tweak |
| 8 | 12…f6 (9:18): the better-developed side wants the centre open → exf6, the e-file onto e6 | ~ "e6 weak" amid noise | BUILD (open-centre-favours-development) |
| 9 | 13…Nxf6 14.Re1 (10:20): Qe2 (hits e6, c4) vs …Nxd4 tactic; the controlled Re1 | ~ "Kf7 imprecise, Be7 was theirs" | alsoGood / temptingRefuted — tweak |
| 10 | 14…Kf7 15.Ng5+ (11:42): the king is a bad defender; Ng5+ forks king and e6 | ✗ fork not named | tactic (fork) on the reply — wire |
| 11 | 15…Ke7 16.Rxe6+ (12:48): order — not Nxc6 (king escapes); Rxe6+ pins c6, d5 wins it | ✓ pin named | moveOrder / temptingRefuted (Nxc6) — tweak |
| 12 | 17…Rc8 (14:12): mate in three, dxc6+ Bf4+ Qxd6# | ✓ "starts mate in three" | forced mate — ok |

Junk to remove at its producer: "axb5 is an overloaded defender" (9.axb5);
the 90-word plan speech after …Ke7; "Check your pieces — is anything loose?"
with nothing loose; "Got it — after your move, they play …" (dictation echo,
walk-only).

His REVIEW of this game starts at 15:15 (Nimzowitsch history; why not Nxd4
after …cxd4; the e5 clamp pawn — stops …Nf6, …Bd6; Nbd2–b3 to win d4 back;
the Greek gift line; …Nge7–g6 to stop it; h3). Review must say these.

## 7. Order of work

1. ✅ Shape table, stale-board rule, their-idea question, tempo, pregame, cadence.
2. ✅ Split play/review.
3. ⏳ Full PLAY bench reads (running) → PLAY table.
4. Tweak the bench for REVIEW beats → REVIEW table.
5. **First game on lock (6si_sctYAS0):** make all 12 play points and his
   review points computed and said — tweak/wire existing computers first, build
   only what is missing (likely: chain-base rule, two-pawn lever, open-centre
   for the developed side). Opening-idea record format + loader built on it.
6. Play the game in Learn and walk it in Review in the app; send David the
   narrations move by move next to his points.
7. **David signs off** → then (and only then) agents: ~6 at a time, batches of
   ~40 games, each saving as it finishes (CLAUDE.md swarm rules; say the cost
   first).
8. Fix the pre-existing failures, regenerate the decision baseline, ship-check,
   `main`, prod 3-instrument audit.
