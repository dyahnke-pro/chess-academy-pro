# THE DANYA PLAN — gold boards → his idea types → computers + decider, one game at a time

Locked by David 2026-12-08. The README's rules hold throughout. Every box is ticked only
with the measurement behind it written next to it (no "done" without the number).

Bars: **boards 99.6%** (his play and his review analysis), **computers and composer 95%**.
Excluded everywhere: sample games he pulls up from the database (famous players in similar
positions) — not checked, not tagged for training, not trained on.

**SUCCESS, THEN TRAINING (David 2026-12-08):** the build succeeds when we can play out all 40
videos move by move and the coach generates his narration ideas at each move. Only then
does training start. Measured per video and overall: his ideas computed (same claim, on the
right board) and spoken, at the 95% bar; boards at 99.6%.

## THE LOOP'S DIVISION OF LABOR (David 2026-12-08)
All steps run at the same time; a worker runs only when its next job is in the queue.
- **Aligner (1):** cues the next videos AND gets their boards to 99.6% (play + analysis)
  before a game enters the loop. Runs on David's Mac for frames/screen reads.
- **Gap judge (1, never builds):** judges which of his ideas our computers already state and
  hands each builder its work list (`scripts/danya-gold/gaps-row<N>.json`). Builders only build.
  BEFORE a list goes to a builder, every open idea names its OWNER: the existing computer that
  already makes that kind of claim and must be extended (`new` only when none comes close).
  The duplicate check is done before building, never after (David 2026-12-08).
- **Builders (as many as the queue needs; the bottleneck):** each builds the computers the
  lead assigns it, on its own branch; never two on one claim.
- **Lead (me):** assigns computers, checks every commit for duplicates, merges.
- **Composer chain (1):** the idea-type list → the decider (his facts only) → the composer.
- **Checker (1, never builds):** reruns the games: his ideas computed AND spoken (recall),
  and what we say that he did not (precision). Reruns every earlier game each round.
- **Held-out:** a few videos never used to build, checked now and then.
Always one step ahead (David 2026-12-08): games 6-10 = the next 5 videos the board session
turns gold. As each turns gold the lead preps its benchmark (items + engine reads, machine
time only). Gap reading for the next 5 waits until this round's computers land and the
rerun is done, so the builders get a fresh list; the judge then reads and turns off.
Loop: 5 games → build every missing computer → rerun → repeat until a rerun shows 100%
→ next 5. Success for the loop: one replay at 100% after the first build. "Done building"
is said only after the rerun confirms it.

## WHAT COUNTS (David 2026-12-08)
- **Meta** (stream, format, viewers, "I'll show it after the game"; 87 tagged) is NOT
  needed: kept tagged, outside the bar, never spoken.
- **Viewer questions ARE needed — answered, not spoken.** Where he answers a question from
  his chat, the coach must answer the same question on the same board the way he does
  (in the app's chat / question box). Benchmark: his question + board + the idea of his
  answer; the coach is asked it and judged on the idea, 95% bar. Only 4 such questions
  survived tagging (the taggers kept his answer as an idea, not the question), so a
  separate pass over the captions extracts them: {video, t, board, question (our words),
  his answer's idea}.
- Fragments (cut-off sentences, 21): no claim to compute; kept tagged, outside the bar.

---

## PHASE 1 — The first 40 videos to the gold standard

The 40 Haiku-tagged, triple-checked videos (`scripts/danya-table/haiku/jobs50.json`).
Tagging, checking and the lead's merge are done for all 40; the board check is not.

### 1.1 The real games
- [x] For each video, the real game(s) from chess.com (`recover-boards.py fetch/match`):
      every played position, python-chess validated, timed to the video by the clock fit.
- [x] Report per video: games found, games missing (`noGame` / `unmatched`), why. (GOLD-CHECKLIST game column; the 3 missing found by hand, plus the session's other games, `session-games.py`.)
- [x] A video whose live game cannot be found is held out of training until fixed by hand. (3dnTa3IoD9g: OTB games not on chess.com, 166 ideas held out; live games missing from the archive are held as `unreadable`.)

### 1.2 The board reader, made to pick, not read
- [x] The screen check reads each idea's frame and PICKS the board among the candidates (`screen-track.py pick`, 2026-12-08; benchmark 5 all 100% of counted boards, see GOLD-CHECKLIST):
      the real game's positions near that time, plus the analysis lines on the table at
      that moment. A read can never invent a board (no two white queens).
- [x] Analysis boards (review lines not played): a candidate counts only if its line starts
      from a real position of the game and every move is legal.
- [x] Measured separately: play boards, review-on-the-game boards, analysis-line boards. (2026-12-08, all 45: play 6,601 of 6,601; review on the game 2,449 of 2,449; analysis lines 1,481 + 112 in play, all right; held out and samples named per video.)
      Each must reach 99.6%; a weak class may not hide inside a good average.
- [x] Every idea gets `boardCheck` (`repin-boards.py`): `ok` / `fixed` (moved to the right board) /
      `other-game` (database sample → excluded) / `unreadable` (held out, named).

### 1.3 Per video, in order (a video counts as gold only when all pass)
- [x] frames on David's Mac (download → ffmpeg 1/5s → delete video; no usage)
- [x] board check run; ideas re-pinned to the right board
- [x] lead spot-check by eye: 10 random ideas per video, frame vs. board
- [x] video board accuracy ≥ 99.6% on play + review (measured on the spot-check and the
      reader's own agreement), written in the checklist below
- [x] commit the gold file for the video

### 1.4 Checklist — the 40 (tick with the measured board accuracy)
The 5 benchmark games (1671V8LrEwk, 26ZXZEiudhA, 2Mys0GRUgM4, 475QvJRimkI, 6si_sctYAS0) and
the gold games are re-checked the same way. Live list: `docs/danya-build/GOLD-CHECKLIST.md`.

---

## PHASE 2 — His idea types (the list the decider speaks from)

### 2.1 Build the list
- [ ] From the 40 gold videos: every idea mapped to the fact that states it on its board,
      and to its TYPE — the claim shape with roles (e.g. "a pawn move gives up a square for
      good and their knight can reach it", "a check that also hits a loose piece", "the try
      is easily met by a block that develops", "the queen is hit but not trapped").
- [ ] Types are sharp, never a family: "any try-line" is not a type.
- [ ] Each type records: his example ideas (ids), the computer + kind that states it, and
      its measured rate (see 2.3).
- [ ] The list lives in one data file (`src/data/danya-types.json`), one row per type.

### 2.2 Wire it — the decider speaks only from the list
- [ ] In the decider, before the handover: every computed fact is matched against the
      types (pure code: kind + roles filled with real pieces and squares). Matched = his.
- [ ] The composer gets TWO lists: his facts (matched, ordered by stakes) and the rest.
      It speaks ONLY his facts. Review: all of them. Learn: the top one or two.
- [ ] The decider makes the lists; the composer only words them (one to one).
- [ ] DELETE the old always-said exemptions (the move's top fact, the opening name, the
      danger step) from README/CLAUDE.md/code — bad rules (David). What he says about
      openings and danger goes in as types.
- [ ] Gate test: on every benchmark board, nothing off-list is spoken; every matched fact
      is spoken in Review; Learn speaks only matched facts.

### 2.3 Every type is measured (this is how the ~400 games dial the decider in)
- [ ] For each type over every gold board: fires (computed), his (he said that idea there),
      rate = his / fires. A type below the bar is split into sharper types or dropped.
- [ ] Recall: of his ideas a type matches, the share actually spoken (target 95%).
- [ ] Precision: of what is spoken, the share that is his idea there (target 95%).
- [ ] Learn and Review reported separately, raw and hand-checked numbers both.

---

## PHASE 3 — Computers (built along the way, game by game)

### 3.1 What a computer must do
- [ ] It computes the claim from the board (chess.js + stored engine reads; no LLM).
- [ ] Its sentence is what he would say: same idea, his order, our words (never his
      sentences), and TRUE on the board where it happened (board-truth checked: every
      piece, square and move named is on that board or legal in that line).
- [ ] No duplicates: extend the computer that owns the claim; the lead checks every
      commit; the commit names what it extended.
- [ ] Wired both ways (teaches AND records the miss).

### 3.2 Done means measured
- [ ] Its ideas on the current game: computed as the same claim (hand-judged).
- [ ] It does not fire as noise elsewhere (its type's rate, 2.3).
- [ ] Its fact reaches the voice (matched to a type, spoken).

---

## PHASE 4 — One game at a time (the loop)

For each game, in order, no batching:
1. [ ] Benchmark the game: every idea on its gold board, all computers' facts (live and
       review), incl. the next game plies after each idea.
2. [ ] Hand-judge every idea: computed (same claim) / partly / not; held-out ideas never
       used to build.
3. [ ] Build the missing computers (Phase 3), rerun the game, re-judge.
4. [ ] Add new types to the list (Phase 2), rerun: every matched idea of his is spoken;
       nothing off-list is spoken.
5. [ ] Report: % of his ideas computed, % of computed spoken (Learn/Review), % of spoken
       that is his, with examples of each. Then the next game.
Every 10 games: score on held-out videos never used to build or fit (generalization check).

---

## PHASE 5 — The rest of the ~400 videos to the gold standard

- [ ] Same pipeline as Phase 1 for the remaining videos (`jobs100.json`, then the full list):
      en-orig captions → real games (recover-boards) → bank-full → Haiku tag → checker ×3 →
      lead merge → board check 99.6% → gold.
- [ ] Batches sized to the usage budget; every video's board accuracy recorded.
- [ ] Each new gold video enters the Phase 4 loop.

## PHASE 6 — Release
- [ ] Held-out score at the bars (95% computed+spoken, 95% spoken-is-his) on videos never
      seen, both registers.
- [ ] main only when David says.
