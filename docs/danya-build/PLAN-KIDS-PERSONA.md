# Plan — the coach persona in the kids section (draft for David, 2026-12-17; research strengthened same day)

Same coach, same computers; a KID register on top. Kids are true beginners (about 5–10), so the persona keeps its
shape (their move first → what yours allowed → a hint → try again → the answer on a tap → the habit) but every part
is simpler, shorter, shown on the board before it is said, and faded as the child proves the skill. Nothing here is
built until David approves. Every rule names its source in brackets; the list is at the end.

**What the research changed in this plan** (each marked ⟲ below):
- The praise rule: the evidence bans the WRONG KIND of praise (about the child, or overblown), not specific praise.
  "Once a minute" was a timer with no evidence behind it; it becomes an earned-moment rule. [P1–P6]
- The hint comes after the FIRST miss, not the second, for the youngest; feedback is always given to a true beginner.
  [F1, F2, F4]
- Mate comes last among the habits, the order the best-known kids' method uses. [C1]
- The word limit is our own number, not a study's; it is now split by age and measured, not assumed. [L1]
- The "more help after failure, less after success" rule lost its classic proof in 2025; the fade now rests on the
  tutoring-system and prior-knowledge evidence instead. [F3, F2]
- A kids' record needs data rules (US children's privacy law), not only a separate table. [D1]

## What stays from the adult persona
- The facts are computed (G0); chess.js validates every move; the DB owns positions (kids non-negotiables 1–2, 17).
- The ladder: they try first; the answer only on a tap or after misses. For a novice, trying and then being corrected
  beats being shown first, provided the correction comes right away and says why. [F4, F1]
- One cause per correction, proven on the board (shown, not explained). [L2, L3]
- The habit, in the SAME words every time — the Steps Method gives children short fixed "reminders" of each lesson for
  the same reason. [C1]

## What changes for kids
1. **Words.** No notation ever (rule 6); piece names and colours ("your knight" — not "horse", check with David).
   One sentence at a time, then stop. Why: working memory grows steadily from 4 to 15 and children under about 7 do
   not yet rehearse words in their heads, so a 6-year-old loses the end of a long sentence while looking at the
   board. [L1] Our numbers (not a study's, to be checked on the tape): **≤ 8 words for ages 5–7, ≤ 12 for 8–10**; the
   app does not know the age, so it starts at 8 and the kid record may lengthen it.
2. **Show, then say — at the same moment.** The cause is SHOWN first (the piece that can capture lights up, an arrow to
   what it takes), then one sentence while it is lit ("Their bishop can take your queen!"). Highlighting what matters,
   speaking while showing, and not printing the same words on screen are among the best-supported design rules.
   Most of that evidence is from older students, so we check it on children by watching, not by assuming. [L2, L3]
   The child moves on at their own pace (a tap), never on a timer (rule 7). [L2 segmenting]
3. **Three habits only, fixed words, in this order:** "Is my piece safe?" (can they take it?), "Can I take something
   for free?", "Does my king have a way out?" — one per mistake kind. ⟲ **Order changed:** the Steps Method teaches
   attack, capture and defending before check and mate, and puts off mating "as long as possible"; ChessKid's early
   levels likewise lead with hanging pieces. So the king habit is not posed until the child has met check and mate in
   the piece hubs. [C1, C2]
4. **No "kind of mistake" talk, no lines, no contrasts with move names** — the contrast is shown on the board (a "safe
   square" glow), never a second move named. A novice needs task-level feedback about this piece and this square;
   talk about the kind of error is for stronger students. [F1, F5]
5. **The ladder, shortened.** ⟲ Try again is always offered; **the hint (a glow on the piece in danger, or the piece
   that can capture) comes after the first miss**; Show me — the move played out, a worked example — after the second.
   Why: immediate, specific feedback helps children with little knowledge and can hurt those who already know the
   idea (Fyfe & Rittle-Johnson, children aged about 8), and for novices a worked example beats unguided search. A
   child who jumps straight to Show me learns less (bottom-out hints), so Show me is offered, not pushed. [F2, F5, F6]
6. **The question before the move** (persona §3) becomes the kid habit prompt, at most every few moves, and fades as
   the record proves it — the same rule in kid words. Help that fades with proven skill is the expertise-reversal
   finding, and Fyfe & Rittle-Johnson show the same flip in children. [F2, F5]
7. **Praise.** ⟲ See the conflict below. Never "Great move!", "Super!", "You're so smart", "You're a chess player":
   praise of the child as a person, even a little of it mixed with good praise, made 4-year-olds give up after a
   setback; overblown praise ("incredibly", "super") made children with low self-esteem avoid challenges. Allowed:
   a plain sentence about what the child DID — "You checked if your piece was safe." Restating the effect ("the
   knight is safe now") stays the default after an ordinary move. [P1–P6]

## Conflicts with the kids non-negotiables — David decides
- **Rule 10: kid mode never reads or writes coach state.** The persona's memory (hold rates, the ladder's record) would
  be coach state. Proposal: a SEPARATE kid record (kid progress in Dexie, already per piece) using the same hold-rate
  maths, never shared with the adult record. ⟲ Added by the research: if a child's record ever leaves the device it is
  covered by the US children's privacy rule (amended 2025; full compliance due 22 April 2026), which requires keeping
  only what is needed, a written retention policy, deleting it when no longer needed, and separate parental consent
  before sharing it with any third party. So: the kid record stays on the device, is left out of analytics events,
  the data drop and any cloud sync, and is deleted with the kid profile. Not legal advice — worth a check before an
  App Store kids release. [D1]
- **Rule 5: praise only on milestones.** ⟲ **Changed proposal.** The research does not support "milestones only": in
  the largest home study the SHARE of praise that was about effort and actions predicted a child's later belief that
  they can improve, and the total amount of praise did not; specific, sincere praise helps, praise that is generic,
  inflated or handed out for nothing hurts. What rule 5 rightly bans is per-move filler ("Great move!" every click).
  New proposal: keep milestone praise, keep the per-move ban on generic praise, and allow ONE kind of in-game praise
  — a plain process sentence when the child **held a habit the board actually posed, unprompted, on a skill that is
  not yet proven** (the adult persona's earned rule, §5/§6b). Never on a routine move, never twice for the same habit
  in a game, never on a proven (green) skill every time. This replaces "once a minute", which had no evidence. [P1–P6]
- **Kid boards are hubs of mini-games and puzzles, not full games** — the ladder lives in the puzzle and guided-game
  surfaces (kidGameCoach, GuidedGamePage, the piece puzzles); sandbox games with their own rules stay as they are.

## What we do NOT claim
- Chess makes children better at maths or reading. The best trial (Jerrim et al., about 4,000 English pupils aged 9–10,
  funded by the EEF) found no effect on maths, reading or science; the meta-analysis that found small gains also found
  that almost no study had a proper control group. The kid section teaches chess for chess, and for fun. [C3, C4]

## Build order (when approved)
1. A kid renderer for the ladder and the why (kid words, show-first, no notation) — same ladder computer.
2. Wire the kid puzzles and guided games; the three fixed habits, in the order above.
3. The separate kid record (device only) and the fade.
4. Audit: `audit-kid-llm-hallucination.mjs` + a new kid ladder check (no notation, the word limits, every claim true on
   the board, no banned praise words, the hint after one miss), read by hand. Watch at least one real child use it
   before release: most of the design evidence is from older learners.

## Sources
Feedback, hints, errors
- **F1** Shute, V. J. (2008). Focus on formative feedback. *Review of Educational Research*, 78(1) — novices and
  low achievers: immediate, specific, short feedback; Hattie & Timperley (2007), *RER* 77(1) — task-level feedback
  for novices.
- **F2** Fyfe, Rittle-Johnson & DeCaro (2012), *J. Educational Psychology* 104(4); Fyfe & Rittle-Johnson (2015),
  *JEP* — feedback helps children with low prior knowledge, can hinder those with more.
- **F3** Wood, Wood & Middleton (1978), *Int. J. Behavioral Development* 1(2) — the contingent-help rule; failed a
  preregistered direct replication with 285 three-year-olds: Smit, de Kleijn, Wicherts & van de Pol (2025), *JEP*
  117(8), 1313–1329.
- **F4** Metcalfe, J. (2017). Learning from errors. *Annual Review of Psychology* 68, 465–489 — errors followed by
  corrective feedback beat errorless learning; the correction must explain.
- **F5** Kalyuga (2003), expertise reversal, *Educational Psychologist* 38(1); Sweller & Cooper (1985) and Renkl's
  faded worked examples — worked examples first for novices, faded as skill grows.
- **F6** Aleven et al.; Razzaq & Heffernan (2010) — bottom-out hints and proactive hints (as in COACH-PERSONA §9).

Praise
- **P1** Gunderson et al. (2013). Parent praise to 1–3-year-olds predicts children's motivational frameworks 5 years
  later. *Child Development* 84(5), 1526–1541; follow-up Gunderson et al. (2018), *Child Development* — via
  mindset to 4th-grade achievement.
- **P2** Cimpian, Arce, Markman & Dweck (2007). Subtle linguistic cues affect children's motivation. *Psychological
  Science* 18, 314–316 ("a good drawer" vs "did a good job drawing", age 4).
- **P3** Zentall & Morris (2010), *J. Exp. Child Psychology* 107(2) — even a small share of generic praise lowered
  persistence.
- **P4** Brummelman et al. (2014). The adverse impact of inflated praise on children with low self-esteem.
  *Psychological Science* 25(3), 728–735.
- **P5** Henderlong & Lepper (2002). The effects of praise on children's intrinsic motivation. *Psychological Bulletin*
  128(5), 774–795 — sincere, specific, about controllable causes; Corpus & Lepper (2007), *Educational Psychology*
  27(4) — preschoolers helped by all kinds; person praise hurt older girls.
- **P6** Mueller & Dweck (1998), *JPSP* 75(1); Kamins & Dweck (1999), *Developmental Psychology* 35(3).

Language and multimedia
- **L1** Gathercole, Pickering, Ambridge & Wearing (2004). The structure of working memory from 4 to 15 years of age.
  *Developmental Psychology* 40(2), 177–190.
- **L2** Mayer, R. E. (2021). *Multimedia Learning* (3rd ed.); Cambridge Handbook ch. 14 — signalling, redundancy,
  temporal contiguity, segmenting.
- **L3** Noetel et al. (2022). Multimedia design for learning: an overview of reviews with meta-meta-analysis.
  *Review of Educational Research* — signalling and contiguity robust; most samples older than our users.

Chess teaching
- **C1** Brunia & van Wijgerden, *Learning Chess* Step 1 manual and workbook (the Steps Method, recognised by the Dutch
  Chess Federation): board, moves, attack and capture, the pawn, defending, check, then mate; mate deferred; short
  reminders; separate "stepping stones" books for ages 6–9.
- **C2** ChessKid lessons and curriculum (Rensch): simple language, incremental levels, visual, puzzle-based; early
  "Hanging Pieces!" lessons. Practitioner source, not a study.
- **C3** Jerrim, Macmillan, Micklewright, Sawtell & Wiggins (2016/2017). Chess in Schools evaluation report, Education
  Endowment Foundation / UCL IOE.
- **C4** Sala & Gobet (2016). Do the benefits of chess instruction transfer to academic and cognitive skills? A
  meta-analysis. *Educational Research Review* 18, 46–57; Sala, Foley & Gobet (2017), *Frontiers in Psychology* 8:238.

Privacy
- **D1** FTC, Children's Online Privacy Protection Rule, final amendments, 90 Fed. Reg., No. 76 (22 April 2025),
  16 CFR Part 312 — effective 23 June 2025, compliance by 22 April 2026.

## DECIDED — David 2026-12-17 17:14: the kid keeps the SAME record as the main coach
"kid keeps same record as main, it will show their progression." So: the same record stores and the same hold-rate
maths, so a child's progress carries into the main coach when they move up. Two conditions to build it safely:
1. **Per person, not per device.** Rows are keyed to the child's own profile, so a parent and child on one device
   never mix (a parent's misses must not shape the child's lessons, or the reverse). Check how the record is keyed
   today before building; if it is device-wide, add the profile key first.
2. **Children's data rules still apply to the child's rows** (see the COPPA section): kept out of analytics, the
   data drop and cloud sync unless a parent consents; deleted with the profile. The legal check stays before a kids release.
This replaces the earlier "separate kid record" proposal (rule 10 changes to: kid mode reads and writes the
student record for its own profile only, and nothing else of the coach's state).

## DECIDED — David 2026-12-17 17:15: process praise approved
"praise is good." One plain process sentence when the child, unprompted, held a habit the board actually posed, on a skill not yet proven. Still banned: praise about the child, overblown praise, generic per-move praise. Milestone praise stays. Kids non-negotiable 5 is rewritten to this when the kids build lands.
