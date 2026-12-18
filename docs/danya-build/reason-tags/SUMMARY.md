# Reason tags — Danya's 18,219 ideas and our 7,583 voiced lesson notes (2026-12-17)

> 🔴 **A checklist, not a benchmark (David 2026-12-18: "Danya is no longer our bench mark").** The counts below say how often reasons appear in his teaching; they do not order the build or grade the coach. The persona (COACH-PERSONA.md) and each cause's stakes decide.

Tagged by Claude Opus 5.5 on David's API credits (~$46 for the ideas, ~$19 for the notes). Tags only — no idea text is committed (reference-only rule). A 200-idea sample was read by hand against the ideas before the full run; primary reasons matched.

## What Danya gives as the reason (primary / any mention)

| reason | primary | % | any | % | why unit today |
|---|---|---|---|---|---|
| tactic | 4089 | 22.4 | 5428 | 29.8 | partly (via material/mate the line shows) |
| opening-theory | 2058 | 11.3 | 2793 | 15.3 | book departure only |
| piece-activity | 2040 | 11.2 | 4375 | 24.0 | no |
| practical | 1551 | 8.5 | 2770 | 15.2 | n/a (not a board cause) |
| pawn-structure | 1250 | 6.9 | 2879 | 15.8 | no |
| plan | 1184 | 6.5 | 2288 | 12.6 | no |
| king-safety | 970 | 5.3 | 2207 | 12.1 | only castling lost to a check |
| development | 904 | 5.0 | 1762 | 9.7 | no |
| weak-square | 897 | 4.9 | 1842 | 10.1 | no |
| material | 846 | 4.6 | 3520 | 19.3 | yes (pawn added by comb fix 4) |
| mate-threat | 651 | 3.6 | 1150 | 6.3 | yes |
| open-line | 538 | 3.0 | 1644 | 9.0 | no |
| endgame-technique | 511 | 2.8 | 771 | 4.2 | no |
| initiative | 450 | 2.5 | 1484 | 8.1 | no |
| space | 133 | 0.7 | 450 | 2.5 | no |
| evaluation-only | 106 | 0.6 | 415 | 2.3 | n/a |
| none | 41 | 0.2 | 43 | 0.2 | n/a |

Tactic motifs: other 1880, pin 668, fork 554, trapped-piece 471, double-attack 439, hanging-piece 423, discovery 243, removal-of-defender 190, deflection 146, overload 106, zwischenzug 95, back-rank 93, skewer 61, decoy 60

Pawn-structure types: other 1206, break 696, passed 339, chain 254, isolated 163, doubled 98, backward 81, majority 37, hanging 4

## Our voiced lesson notes — does the note carry a why?

full why (cause + contrast) 1743 (23%), a reason without a contrast 3596 (47%), describes only 2244 (30%). Endgame notes describe most (39%).

## Build order for the missing cause computers (by how often he uses them, excluding what the why unit already proves)

1. piece-activity (11.2% primary, 24% any)  2. pawn-structure (6.9% / 15.8%; breaks 696, passed 339, chain 254)  3. plan (6.5%)  4. king-safety beyond castling (5.3% / 12.1%)  5. development (5.0%)  6. weak-square (4.9%)  7. open-line (3.0% / 9.0%)  8. initiative  9. endgame-technique.

Per-type detector specs (patterns he uses, how a program detects each, what it proves, examples by idea id) are in `cause-specs/`.

## What exists vs what to build (`cause-specs/*.map.md`, Opus against `COMPUTER_CATALOG`)

| reason type | patterns already computed | partly | new |
|---|---|---|---|
| tactic | 11 | 1 | 0 |
| plan | 12 | 14 | 0 |
| endgame-technique | 8 | 24 | 4 |
| king-safety | 6 | 11 | 1 |
| piece-activity | 5 | 13 | 0 |
| pawn-structure | 4 | 14 | 2 |
| initiative | 4 | 14 | 0 |
| open-line | 2 | 15 | 3 |
| weak-square | 2 | 11 | 1 |
| development | 0 | 18 | 0 |
| practical | 13 | 24 | 3 |

Read: almost every reason he gives is already computed by some computer. What is missing is mostly the CONTRAST (what the other move fails to do) and the hand-off into the why unit (its `computedCause`). So next week is mainly wiring existing computers into the why unit with a contrast, not building new computers — the "new" column is the short build list. A machine read: verify each "exists" against the code before relying on it.
