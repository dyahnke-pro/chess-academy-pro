# Danya build — running TODO (kept as things come up; newest decisions first)

Started 2026-12-09 at David's ask ("be taking notes of things we need to do as they come up").
Tick a line when it's done; never delete one.

## Firing rules (the next big step)
- [ ] Lessons fire on EVENTS, not standing states (David 2026-12-09 08:33):
      1. the state starts or changes (a piece up, centre opens, clock low) — once per state;
      2. the principle is TESTED on a move: the move played breaks it, or the engine's best move was it.
      Event 2 computed by running the lesson's computer on the played move AND the engine's best move.
- [ ] Then weight per family: P(he says it | board) on condition strength (lead size, move no., phase, clock);
      fit on games 1–29, test on 30–34 before the held-out videos.
- [ ] Lessons get priority in the decider over board facts (they are the most important to have said).
- [ ] Report first in every fit: how many of his labelled lesson boards STILL fire after the rules.
- [ ] Measure narration latency on the live Learn board after the rules (move → first word). If slow: speak
      engine-free facts first, engine-backed ones after.

## Grader
- [x] Lesson grader by claim family (scripts/danya-gold/grade-lessons.py), labels from rows + labeller.
- [ ] Label every chunk: r7 done, r6 running, r5…r1 after their re-grade.
- [ ] Board grader over-credits long facts that name many moves (tryLines): credit the claim, not move overlap.
- [ ] Noise numbers in grade-lessons count "no labelled idea of that family" — fine once every chunk is labelled.

## Not computed yet (lessons he says that no computer makes)
- [ ] General principles (r7 labels): knights before bishops, two tempi on one bishop, queen in a supporting role,
      prepare slowly / attack fast, attack in order, flexible setups, don't fear one-move threats, develop without
      blocking your pawns. More will come from the other chunks' "none" labels.
- [ ] Where our facts DISAGREE with his board read (r7: 6 ideas — taking opens it up vs Bg5; Nc3 develops vs our
      "slip"; pin hard to meet vs "breakable"; b5 harmless vs "drops a pawn"; e5 fine vs fianchetto; c4 central vs
      "toothless"): engine look each, then fix whichever side is wrong.
- [ ] Builders' "best candidates left unbuilt" lists (each round's report) — collect into one list.
- [ ] MMEL#95: "no kingside attack in this structure" (the wrong opposite claim is now blocked; the right one isn't built).

## Data
- [ ] 34 games, not 40: -B2wrOqn5sQ (commentary on others' game), HiCeU8tIh0U + PmStO-m1Eu4 (hand-found games,
      no stored game id). Recover their game ids to build them.
- [ ] 475QvJRimkI#110 "they play fast": clocks don't support it — check the board.
- [ ] ~50 "remark" ideas from the builders + labeller remarks: David to confirm they stay out of the lesson count.
- [ ] Board-doubt rows (gold boards matched to the wrong moment, e.g. many in JzGMXud3GWE, QJ3Y Fried Liver talk):
      re-board them from the board-check timelines.
- [ ] Bench: games 1–5 benchmark dir has no try-reads for later rounds (r7 builders couldn't compute 4 try ideas).

## Product (after the build)
- [ ] Lichess import: add clocks=true; store time control on every imported game (README §clocks).
- [ ] David's favourite 3Qw4AL8RDOw: board-check it.
- [ ] DeepSeek top-up (David's call): the live coach LLM is down.
- [ ] Nothing goes to main until David says.

## Infra
- [ ] Container restarts: every long run is resumable; if restarts get costly, move grading to David's Mac or a
      GitHub Actions job.
- [ ] Never 3 builders + grading + a fires check at once (OOM kills).

- PRIORITY (David 2026-12-09 9:47): move order first. Explaining why one move order beats another (X before Y, and what the other order allows) is the most important gap. Build it as one general move-order computer: try the swapped order on the board and with the engine, and say what it allows. Judgement words ("strong", "not dangerous") are minor and come last.
