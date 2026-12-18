# Cause computer spec — practical
1551 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Simplest of several winning moves — 21
- Detect: Use MultiPV 3-5. Take every move within ~0.3 of the best eval that is still winning (>= +2, or a mate score). Score each for simplicity: not a check, no long forcing sequence, trades material (especially queens), short PV before the eval settles, and SEE >= 0 for all our pieces afterwards. Flag a sharper or flashier candidate that gains no eval, or that drifts toward 0.00 through repetition or a drawn ending, while the quiet candidate stays winning.
- Proves: The plain move keeps the decisive edge with the least calculation and risk. The spectacular or engine-only line adds danger and gains nothing, and sometimes only draws.
- Checkable with: needs engine line
- Examples: F7UDk49ESWs#12, dqYU2XP72pM#33, 6nEI2p3ftgk#29

## Unsound or premature sacrifice refuted — 16
- Detect: The candidate gives up material (SEE < 0, or a piece moves to a square attacked by lower-value pieces). After the opponent's most forcing reply (capture, check or queen attack), often followed by a king step or interposition, the engine eval falls more than 1-2 pawns below the quiet best move, with no mate. A variant: the mover was only modestly better (+0.7 to +2) and the sacrifice turns this into equal or worse.
- Proves: A concrete defence breaks the attack. The sacrificer is left down material with no compensation, while a normal move kept the edge.
- Checkable with: needs engine line
- Examples: -Am8glebGwQ#20, 898k4qkY0vg#44, w9n36SfEhfU#10

## Threat is harmless: null-move probe — 17
- Detect: The opponent's last move creates a new attack, a check, a forcing-looking idea, or an offbeat opening move. Pass the turn (null move) and let the engine carry out the threat. The eval change is under ~0.5. The best move is then a calm control or developing move, a simple block of the check, or a counter-move that lets the capture happen. Compare it with the reflex reply: capture, retreat, king walk, or a reflex move such as Re8 against a Bh6 trade. The reflex reply scores equal or worse.
- Proves: The threat costs little when it is executed. Spending a tempo against it, or overreacting, is what actually loses ground.
- Checkable with: needs engine line
- Examples: PmStO-m1Eu4#48, HvrXmUORIcQ#17, E0cMsom-N7E#0

## Simplify or trade when ahead — 15
- Detect: Material is >= +2 to +3, or eval >= +1. A candidate trade (queen exchange, equal capture with SEE 0, or accepting the opponent's offered trade) keeps the eval in the winning range. Afterwards the opponent has fewer checks, captures and attackers near our king than after the complicating alternative.
- Proves: Trading turns the material plus into a low-risk win and kills counterplay. Avoiding trades by reflex keeps the opponent's chances alive.
- Checkable with: needs engine line
- Examples: vMY6Wr3niUg#11, DnJl1cmihNQ#27, IEnsliJAt3U#59

## Keep the tension — 11
- Detect: A capture, exchange, or pawn push that resolves attacked/attacking contacts is legal (pawns attacking each other, a piece attackable by a pawn, a locked centre with >= 2 blocked d/e-file pairs). MultiPV shows a non-resolving move (adding an attacker, a waiting or improving move, or a check elsewhere) scoring >= the resolving move. The contact still exists after it.
- Proves: The pending capture or push restricts the opponent and can still be played later. Releasing it lets them off the hook or spends the threat for nothing.
- Checkable with: needs engine line
- Examples: -Am8glebGwQ#33, PmStO-m1Eu4#7, 9JUlD51s6zE#33

## Set problems: narrow the defender's path — 11
- Detect: For each candidate, count opponent replies that keep the eval within ~0.5 of their best. Prefer a candidate where only 1-2 replies hold, and those replies are non-forcing or unnatural, while natural replies (captures, checks, development) lose. The candidate can be equal to or slightly below a quiet move objectively.
- Proves: The move is practically strong because the opponent must find a narrow only-move. The quiet alternative lets them defend with natural moves.
- Checkable with: needs engine line
- Examples: 1tbpB-Qrqds#61, 3Qw4AL8RDOw#18, 9JUlD51s6zE#56

## Poisoned bait / tunnel-vision grab — 10
- Detect: A capture of an undefended or under-defended unit is legal (SEE >= 1, often a far-side pawn like Qxb2 or a big gain like Rxh8). After it, within a few plies the engine shows one of these: the opponent recovers more material or mates; a square the capturer guarded (e.g. g7) is now attacked and undefended; a file opens toward our king; or the capturing piece is trapped. Alternatively, another move (often on the opposite wing) scores >= 1.5 more.
- Proves: The grab abandons a duty or misses a stronger idea elsewhere. The material count alone misleads.
- Checkable with: needs engine line
- Examples: Fz0_pECE5vo#21, ILYWTV0uCio#20, r7W4yl6y29c#125

## Loose piece / hanging-material scan — 9
- Detect: After a candidate, or after any big material change, use chess.js to list three things. First, own pieces attacked and undefended, or attacked by lower value (SEE < 0). Second, every opponent check and capture. Third, newly gained escape squares for the enemy king. A move landing a piece with SEE < 0 hangs material. The correct move leaves none of these, or parries the most dangerous check or capture.
- Proves: The hasty or panic move drops material to a direct capture or check. A neutral or defending move keeps the balance.
- Checkable with: chess.js only
- Examples: JwmxAagJ7bQ#26, Qe6L7y3bdjM#31, iCtRgphJ3_8#11

## Refutation one ply deeper — 8
- Detect: The candidate (often a capture that wins material statically) looks fine against obvious replies. Enumerate all opponent legal replies after it. The engine's best reply is either a quiet move (often a queen move) that is neither check nor capture, or a recapture, fork, pin, or check that restores material. Material or eval after the candidate plus that reply is no better than before.
- Proves: The move fails because one opponent reply was never checked. The alternative does not allow it.
- Checkable with: needs engine line
- Examples: 11hlPJYNX_s#62, bRMHNmDMLqw#10, 1AMYr01rkHE#59

## Feared grab or sacrifice is safe to accept — 8
- Detect: Our capture is on a traditionally feared square (Qxb2, Bxb7, a gambit pawn), or the opponent offers material, often with check. After taking, three conditions hold: the capturing piece is not attacked by lower value; it has >= 2 safe retreats or the trapping move is illegal or blocked; and the engine line shows no net material loss.
- Proves: The feared refutation does not exist. Declining gives up material for nothing.
- Checkable with: needs engine line
- Examples: TIpUDMzQVmU#21, bRMHNmDMLqw#29, Z5QLUtjiGFg#16

## Quiet improving move when no threat exists — 6
- Detect: A null move shows the opponent gains < 0.5, and their best replies contain no check, capture, or attack on an undefended piece. The engine's best move is a non-capture, non-check improvement: a pawn push, development, a regroup, or doubling rooks. It scores >= the forcing or sacrificial alternatives.
- Proves: With nothing to parry, slow improvement keeps the edge and removes tricks. Forcing play commits early and gives back part of the advantage.
- Checkable with: needs engine line
- Examples: nSASokndzVQ#56, j_KLuENJVaw#54, vB8yLBR5lHs#11

## Consolidate instead of greedy cash-in — 6
- Detect: Eval >= +3. Compare a consolidating move (all pieces defended per chess.js, fewer opponent checks and captures afterwards) with a material grab that leaves a piece undefended or allows checks. Prefer consolidation when its eval >= the grab's eval.
- Proves: The edge is kept with no counterplay. The grab hands back eval or allows tactics.
- Checkable with: needs engine line
- Examples: YzI6qI-33_U#32, Q0CTfDwnd3A#69, Ust1WJO7KQ0#70

## Missed candidate outside the forcing set — 5
- Detect: Generate all checks and captures, including multiple captures on one square. If the MultiPV best move is not in that set, and every forcing candidate is >= 1.0 worse, flag it. This includes a 'third option', such as sliding a rook along a file shared with an enemy rook instead of capturing or leaving the file.
- Proves: Each obvious candidate fails to a concrete reply. The overlooked move keeps the advantage.
- Checkable with: needs engine line
- Examples: ktoa6lk6qNk#82, kbQl_tsSo8w#48, _X7t6o3o6JM#33

## Hope-chess move — 5
- Detect: The candidate (sacrifice, check, flashy shot) wins against the natural reply but scores below a quiet alternative against the engine's best reply. Variant: after our grab, the opponent's desperate counter-threat brings the eval back to equal.
- Proves: The move depends on an opponent error. The quiet move holds against every defence.
- Checkable with: needs engine line
- Examples: U7pqt57VwuU#8, Ty0DEz4Wevw#33, XvyJvuj8NdM#62

## Quiet move that prepares the tactic — 5
- Detect: The engine's best move is a non-capture, non-check, non-attacking move. The second-best is >= 1 worse. Either the PV end position contains a forced tactic enabled by that move, or a tactic X that fails now (to exactly one defender or a loose piece) wins after the preparatory move.
- Proves: The slow move removes the single flaw or sets up the shot. Forcing it immediately fails.
- Checkable with: needs engine line
- Examples: GdaU7wpOArs#14, -Y5bZoD6TM0#10, BmFrJuPdwxE#37

## Desperado with a doomed piece — 5
- Detect: Our piece is attacked with SEE < 0 on its square, and every legal destination also has SEE < 0. Enumerate its captures and checks. Pick the one maximising material taken, checks gained, or damage to the enemy king's pawn shelter. Compare it with a retreat or ignoring the attack.
- Proves: The piece is lost anyway, so it should take the most with it.
- Checkable with: chess.js only
- Examples: UiNSl_OnvDQ#25, ihv2TK04WPg#22, j2PgJHNFH0c#19

## Prophylaxis against the only counterplay — 4
- Detect: The opponent has a resource T (a threat move or a tempo-gaining check) that improves their eval if allowed. Quiet candidate P (queen to a controlling square, h3, a king step covering a check square) makes T illegal or bad, while our eval stays winning. Compare with an immediate active move after which T still works.
- Proves: Removing the single resource first makes the rest safe and costs nothing.
- Checkable with: needs engine line
- Examples: -rqPeGKVPbA#25, 7Tueff34xjA#35, W8YPj9QMtEs#80

## Only move: precise answer required — 4
- Detect: The engine's top move is >= 1.0 better than the second in a roughly balanced position. Or the opponent's last move is engine top-2 and carries a tactical threat (a fork, or a capture with check) that wins material against natural replies, with only 1-2 legal replies holding.
- Proves: The threat is real and urgent. Natural-looking moves collapse.
- Checkable with: needs engine line
- Examples: K8QMjqu0_MY#29, YQhpedRR2Y4#25, W8YPj9QMtEs#13

## Exhaustive discoveries and mating-net coverage — 4
- Detect: List pieces standing between our slider and the enemy king, and try all of their legal moves (discovered checks). Compute our attack map around the enemy king, then test checks or king moves for mate or discovered attacks, including a seemingly idle piece already covering an escape square. When defending, list all interpositions on the threat line.
- Proves: The winning or only-saving move sits among moves a quick scan skips.
- Checkable with: chess.js only
- Examples: GwJ8yk2hsT8#61, l65FZlRkWcM#18, J6MDnL_B83w#9

## Trappable or loosely defended target — 4
- Detect: One of these holds: an enemy piece has 0 safe moves and we can attack it more times than it is defended; a piece's only defender is a queen or rook that can be hit with tempo; a minor piece with <= 1 safe retreat can be hit by a pawn push. Also check the reverse: if the enemy queen still has >= 1 safe square, there is no trap.
- Proves: Material is won by hitting a piece that cannot escape. Chasing a nonexistent trap only risks material.
- Checkable with: chess.js only
- Examples: k4T6TJGOSA0#29, nSASokndzVQ#37, k9lpwbZ1Cyw#34

## Worse side keeps pieces and complexity — 3
- Detect: Eval <= -1.5 for the side to move. Among candidates, pick the best-scoring move that does not trade pieces or queens, and count the opponent's tactical pitfalls remaining.
- Proves: Keeping material preserves chances for the opponent to go wrong at no extra eval cost. Trading eases their conversion.
- Checkable with: needs engine line
- Examples: UDDLO-WuOmE#25, PmStO-m1Eu4#27, W8YPj9QMtEs#150

## Pointless checks vs quiet stronger move — 3
- Detect: Candidate A is a check the defender can block or step away from. A null move shows no opponent threat. Quiet candidate B scores >= 1.0 more. Game-history variant: the same queen gives >= 2 checks while other pieces stay still and the eval does not rise.
- Proves: The check achieves nothing or drives the king to safety. Bringing in more force or a quiet double attack is stronger.
- Checkable with: needs engine line
- Examples: GbY7R4GYN_M#52, K8QMjqu0_MY#42, vtY88mBc088#48

## Several near-equal good moves — 3
- Detect: MultiPV has >= 2 moves within ~0.3 of the best, all above the winning or equal threshold.
- Proves: There is no only-move, so time spent hunting for the 'right' one is wasted.
- Checkable with: needs engine line
- Examples: GqdveDSL2SA#4, MmF7dhysiAQ#36, KwU9YZOZkQU#33

## Reversible probing move — 3
- Detect: A piece move whose origin square can be reached again next move. Its eval is >= the best quiet alternative. It creates a threat or forces a choice (e.g. kicking a knight from g4).
- Proves: The probe costs nothing and sets a problem. A committal move does not.
- Checkable with: needs engine line
- Examples: KwU9YZOZkQU#103, KwU9YZOZkQU#45, Nl9vUi1_ha0#2

## Non-committal safe move — 3
- Detect: A quiet move such as a rook to an open or central file. No pawn advance, no squares lose pawn cover, no material loss, eval within ~0.3 of best. Compare with committal pawn-storm attacking moves.
- Proves: The move keeps flexibility, especially under time pressure. Early attacks fix the structure.
- Checkable with: needs engine line
- Examples: j_KLuENJVaw#14, kO23hnArI4Y#36, j4-gTbXfwXg#16

## Single-purpose pawn move with lasting cost — 3
- Detect: A pawn push or capture parries one threat. Afterwards chess.js finds at least one new weakness: a hole no pawn can cover, a backward or isolated pawn, or an opened file next to our king. A piece-based defence scores equal or higher.
- Proves: The pawn move creates a permanent weakness that the alternative avoids.
- Checkable with: needs engine line
- Examples: uJro3yCDEgk#22, ukVf_JfGTOw#104, lWVZLZdQHcY#33

## Return material for safety and activity — 2
- Detect: The move lowers our material balance, but the eval holds or rises. Opponent checks and attackers near our king drop to about zero.
- Proves: Extra material that cannot be used is worth less than king safety.
- Checkable with: needs engine line
- Examples: IHjt6amFgyE#22, OMpuTbOzyoc#36

## Queen attacked: retreat vs give it for pieces — 2
- Detect: Our queen is attacked. Compare net material and eval for safe retreats (after the opponent's follow-up forks or discoveries) against giving the queen for two or three minors, or a rook plus a minor.
- Proves: Picks the cheaper option. A calm retreat often refutes a scary tactic.
- Checkable with: needs engine line
- Examples: f5V0W6btKdY#12, ieznxMQccW0#8

## Move-order reversal — 2
- Detect: A two-move idea A,B. Generate B,A, check legality with chess.js, and compare the engine eval of the two orders.
- Proves: One order allows an intermezzo or recapture. The order is the cause of the difference.
- Checkable with: needs engine line
- Examples: C6vYlx-lS6g#78, Di-5aO2lddU#25

## Recapture choice: pawn vs piece — 2
- Detect: After a capture on X there are >= 2 recaptures, one by a pawn and one by a piece. Compare remaining piece count, whether further captures on X remain, the pawn-structure change, and the eval gap (< 0.5 means a style choice).
- Proves: The pawn recapture keeps tension and options. The piece recapture liquidates and reduces calculation.
- Checkable with: needs engine line
- Examples: ktoa6lk6qNk#10, nkDlJMpLezk#72

## Sacrifice sized by material — 2
- Detect: Measure the deficit after the sacrifice (1 pawn vs >= 3 points) and track whether the eval compensation lasts over the next N plies.
- Proves: A pawn investment allows a slow build-up. A piece sacrifice must pay at once.
- Checkable with: needs engine line
- Examples: O0JmBfMtiWs#24, Ov4J-FZWoQg#45

## Most accurate conversion — 2
- Detect: Several moves are winning (>= +3 or mate). Compare mate distance, or plies to a decisive material gain. Flag a move that shortens the win by more than 10 plies or turns a big plus into forced mate.
- Proves: The precise move ends resistance. The others let the game drag on.
- Checkable with: needs engine line
- Examples: srNXYAsaX7I#77, ugFdVSBkKoA#35

## Defender's counterattacking break — 2
- Detect: Our eval has been <= -1 over the previous N plies. A pawn break or forcing move raises the eval or creates a new attack on the enemy king or a piece, compared with passive defence.
- Proves: This is the one moment the defence can strike back.
- Checkable with: needs game history
- Examples: Ust1WJO7KQ0#96, VOQ7DlsATuc#30

## Capture that seizes the initiative — 2
- Detect: A central capture opens lines toward the enemy king. Our count of legal checks and attacks near their king rises, while the calm alternative lets the opponent make the first forcing move.
- Proves: In sharp open positions, holding the initiative decides.
- Checkable with: needs engine line
- Examples: fABTn305-Eg#24, dJYcXok1_wQ#13

## Double attack on pawns or pieces — 2
- Detect: After a queen move, the queen attacks >= 2 enemy units that are under-defended. Or after a knight takes a central pawn and is recaptured, a pawn push attacks two pieces worth more than a pawn.
- Proves: The opponent can save only one target, so material is won.
- Checkable with: chess.js only
- Examples: kO4qTTR0B7o#5, i9lgxqlkUgQ#1

## Greedy queen entry allows perpetual or repetition — 1
- Detect: After our queen enters (e.g. Qxa7), an enemy rook on an open file can attack it repeatedly, and the forced queen moves repeat a position from the game history, or the queen has no square off the attacked lines.
- Proves: The win is held to a draw. Avoiding that file keeps the win.
- Checkable with: needs game history
- Examples: KV90PAgPO2A#5

## Push the enemy queen offside — 1
- Detect: The candidate attacks the queen. After its best retreat, compare the queen's mobility and its attacks on central squares and squares near our king before and after, and check whether it ends on a far wing.
- Proves: The move measurably reduces the queen's activity.
- Checkable with: chess.js only
- Examples: 898k4qkY0vg#77

## Move gifts a 7th-rank passed pawn — 1
- Detect: After the move and the forced recapture, an enemy pawn stands on its 7th rank with no opposing pawns ahead on its own or adjacent files.
- Proves: The promotion threat explains the eval collapse.
- Checkable with: chess.js only
- Examples: 8QxDmN_BMaU#45

## Opposite-side castling race — 1
- Detect: The kings are on opposite wings (a-c files vs g-h files). For each candidate, count pawns advanced toward each king, open files toward each king, and attackers on each king zone.
- Proves: The move that speeds our storm or slows theirs wins the race.
- Checkable with: needs engine line
- Examples: _X7t6o3o6JM#17

## Material imbalance signature — 1
- Detect: Material totals are roughly equal but the piece types differ, e.g. two minors vs rook (plus pawn), or queen vs two rooks.
- Proves: Entering an unclear imbalance is a deliberate practical choice, not a miscalculation.
- Checkable with: chess.js only
- Examples: lryqtSMy4pY#87

## Build notes
A two-line comparison of material, mate, king/castling and bishop pair sees only final material, mate and king status. It catches sacrifice refuted, grab loses material and simplify when ahead only when the material outcome differs. It is blind to everything below.

(1) Eval gaps with equal material: simplest winning move, consolidate vs grab, quiet improving move, missed candidate, hope-chess, pointless checks. Detector: MultiPV 3-5. Tag each move with isCheck/isCapture, PV length to eval stabilisation, and opponent checks/captures count after the move. Report the eval delta plus these tags.

(2) Practical difficulty: set problems, only move, several good moves. Detector: for each candidate, run MultiPV on the opponent's replies and count replies within 0.5 of their best; at our node, count our moves within 0.3 of best.

(3) Threat reality: harmless threat, prophylaxis, quiet no-threat. Detector: null move (flip side to move in FEN, clear en passant, reject if in check), take the engine eval delta, and test whether threat move T is still legal or good after candidate P.

(4) Tactical safety of the board itself: hanging pieces, desperado, trappable target, double attack, discoveries. Detector: chess.js attack maps plus a simple SEE per square; count safe moves per piece; enumerate slider-blocker moves and test mate with isCheckmate().

(5) One-ply-deeper refutation and poisoned grabs. Detector: after the candidate, enumerate all replies and flag when the engine's best reply is quiet (neither check nor capture). Also diff defended/attacked sets around our king before and after the capture.

(6) Tension: detect contact pairs (pawn or piece mutually attacking) before and after the move; tension is released if the count drops while MultiPV says a non-releasing move scores at least as well.

(7) Structure: passed pawn on the 7th, single-purpose pawn weakness, opposite castling. Detector: per-file pawn scan for passed, isolated and backward pawns, and holes (squares no own pawn can ever attack); king files on opposite wings plus advanced-pawn counts toward each king.

(8) Activity and mobility: queen pushed offside, initiative. Detector: piece mobility, and attacks into the king zone or centre, before and after.

(9) Trade-direction logic: simplify when ahead, keep pieces when worse. Detector: non-pawn piece count change combined with sign of eval and material.

(10) History-based: repetition, empty queen checks, defender's break. Detector: position-hash repetition count, the same piece giving consecutive checks with a flat eval, and an eval trend over N plies.

(11) Move order: swap A and B, check legality, and compare final material and eval.

(12) Imbalance: compare piece-type counts by type rather than total points.