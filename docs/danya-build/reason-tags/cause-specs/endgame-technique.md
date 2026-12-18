# Cause computer spec — endgame-technique
511 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Simplify when materially ahead (and pick the right trade) — 51
- Detect: The side to move leads in material by at least one pawn (P=1, N=B=3, R=5, Q=9). The candidate move captures, offers or forces a trade of like pieces. The engine line completes the trade within a few plies. Afterwards the opponent's non-pawn piece count is lower and the eval is unchanged or better. Contrast lines: the line that keeps pieces on gives the opponent checks, threats or perpetual resources. A different trade reaches a drawn ending type, such as a pawn ending or opposite-coloured bishops.
- Proves: Trading removes the defender's counterplay while the material edge stays the same, so the win becomes routine. Avoiding the trade, or making the wrong trade, keeps drawing chances alive.
- Checkable with: needs engine line
- Examples: 5EzQZ6y0shc#18, Ust1WJO7KQ0#14, 4Vbr9EQoGd4#67

## King centralisation / activation in the endgame — 43
- Detect: Queens are off, or non-pawn material is low. The candidate king move reduces the king's Chebyshev distance to d4/d5/e4/e5, to its own passer's path, to enemy weak pawns or to a key entry square. The distance is measured along paths that avoid attacked squares. Shouldering also counts: the king takes squares next to the enemy king's route. Contrast moves are a king going toward the edge or corner, or a premature pawn push or waiting move.
- Proves: The active king escorts pawns, wins pawns and blocks the enemy king. The passive move lets the enemy king reach the decisive squares first.
- Checkable with: chess.js only
- Examples: 358seoKegqA#34, 7Tueff34xjA#34, KwbAHRLJ1RY#37

## Create and advance a passed pawn — 24
- Detect: A pawn has no enemy pawns ahead of it on its own file or the adjacent files. Alternatively, the move creates such a pawn, typically from a wing majority. The candidate pushes the passer or clears its path. In the engine principal variation (PV) the pawn's rank rises toward promotion, or the eval jumps as it advances. Bonus when the passer is an outside passer, the one farthest from the enemy king.
- Proves: The passer turns the advantage into a queen or wins a piece for it. Slower moves let the defender blockade.
- Checkable with: chess.js only
- Examples: 7Tueff34xjA#60, G1UdMY89U1k#34, bXAHcPB2hEk#39

## Rook (or heavy piece) behind the passed pawn — 20
- Detect: A rook or queen stands on the passer's file on the side away from the promotion square, with no pieces between them. If it is our rook, it supports the pawn. If it is the enemy's, it attacks the pawn. A rook in front of its own passer is flagged as bad. When attacking an enemy pawn, a rook hitting it from the side beats a frontal attack. Also flag an enemy rook that stands in front of our passer as a passive blockader.
- Proves: A rook behind the pawn gains scope with every push and cannot be cut off. A rook in front blocks the pawn or ties itself down.
- Checkable with: chess.js only
- Examples: 2jXSWOTKx8M#117, C14ui8o_esM#44, dqYU2XP72pM#40

## Zugzwang / waiting move / triangulation — 20
- Detect: The candidate is a quiet move (no capture, no check), such as a king triangle, a rook shuffle, a pawn freeze or a decoy pawn. Null-move test: with the opponent to move, every legal reply loses eval or material. With the other side to move, the eval is about equal. Triangulation shows as a 3-move king loop back to the same square with the move transferred to the opponent.
- Proves: The defender loses only because he must move and give up a key square or a defended unit. Committal contrast moves hand the move obligation back.
- Checkable with: needs engine line
- Examples: IloLuuXW7lE#57, dqhX895Md84#71, 3XUh57mV8a8#47

## Rook on the 7th/2nd rank — 19
- Detect: A rook lands on the opponent's second rank. Count the enemy pawns it attacks that are undefended or defended only once. Check whether the enemy king is confined to the back rank and whether a second rook or the queen can double on that rank. A related case is a rook attacking a backward or isolated pawn whose capture frees our own passer.
- Proves: The rook wins pawns, often creating a passer, and boxes the king in for mating threats. A passive rook move leaves the pawns safe.
- Checkable with: chess.js only
- Examples: 1rcEbI44WqE#29, 7Tueff34xjA#11, Oj04sSCzraE#35

## Stalemate trap when converting — 16
- Detect: Apply the candidate move: chess.isStalemate() is true, or the defender has 0 king moves and at most 1–2 other legal moves. Compare with a sibling move that reaches the same goal, such as a promotion, the capture of the last pawn or a restricting queen move, but leaves at least one legal move. Variant: queen restriction is done with a shrinking box that leaves the king one flight square.
- Proves: The careless move draws a won position. The correct move keeps a legal move for the defender (often a pawn left alive on purpose) until mate.
- Checkable with: chess.js only
- Examples: NqtT3roFaBs#55, 4X7vf-KZoo0#49, 7Tueff34xjA#40

## Rook cuts off the king (or shields own king) — 15
- Detect: After the move, a rook controls a full file or rank lying between the enemy king and the passer, its path or a target square. Every king path to those squares crosses a square the rook attacks. Compare the enemy king's shortest legal path length before and after. Shield variant: our rook sits on our king's rank or file, between it and the enemy rook.
- Proves: The defending king cannot reach the pawn, so the pawn advances. Removing the cut-off lets the king arrive in time.
- Checkable with: chess.js only
- Examples: 2jXSWOTKx8M#55, 55gXMP9N5sM#63, NkfhN1_sC4E#67

## Rule of the square / minor piece too slow — 12
- Detect: For a passer, compare the moves it needs to promote with the defending king's Chebyshev distance to the promotion square, adjusting for side to move. Also compute knight-move distance, or bishop access, to any square on the pawn's path. A rook pawn counts as extra hard for a knight to stop.
- Proves: If the king is outside the square and no piece can reach the path, pushing wins. A quiet move, or a king that steps into the square, stops the pawn.
- Checkable with: chess.js only
- Examples: -Am8glebGwQ#26, HiCeU8tIh0U#20, SV-y9Ai7QkA#45

## King shelter from checks (Lucena bridge, queen-ending shelter) — 12
- Detect: Our pawn is on the 7th rank, or we have an extra passer with heavy pieces still on. After each candidate step, enumerate every enemy checking move. Success means each check can be blocked by our rook, pawn or queen, or the king reaches a square from which no check is available. Covers the rook bridge on the 4th/5th rank, king walks such as Kb7-a7, and a king on g2 behind its pawns.
- Proves: The checks run out and the pawn promotes. Other routes leave an open checking line, so the game becomes a perpetual check or the king is driven away.
- Checkable with: needs engine line
- Examples: 2jXSWOTKx8M#57, 358seoKegqA#53, K8QMjqu0_MY#18

## Pawn race tempo count — 11
- Detect: Pawn ending, or a king-and-pawn race. For each side, count the moves to promote, adding 1 for the side not to move, plus king distances to the critical pawns. Check whether one side queens with check or covers the other promotion square. Candidate moves include tempo-gaining waiting pushes or deflecting pawn pushes, compared against a direct push.
- Proves: The chosen move wins or saves exactly one tempo, so its side promotes first. The contrast move flips the race and the eval sign.
- Checkable with: chess.js only
- Examples: NqtT3roFaBs#45, NqtT3roFaBs#50, dqYU2XP72pM#77

## Pile up on a weak pawn — 11
- Detect: Find an enemy pawn that cannot be defended by a pawn (isolated, backward or overextended). After the move, our attackers on it outnumber its defenders and the static exchange evaluation (SEE) is positive. A frequent version is a rook switching laterally, or a bishop-plus-rook battery, while the enemy king is far away.
- Proves: The extra attacker wins the pawn by force. Equal numbers, or merely blockading the pawn, win nothing.
- Checkable with: chess.js only
- Examples: 0ipLPOAN_m8#55, 1rcEbI44WqE#26, W8YPj9QMtEs#79

## Remove or deflect the blockader of an advanced passer — 9
- Detect: Our passer is on the 6th or 7th rank. A single enemy piece or king stands on, or controls, the square in front of it or the promotion square. The candidate attacks it with a lower-value piece, checks it away, offers a queen trade on the square it covers, or sacrifices to deflect it. In the PV the blockader leaves and the pawn advances or promotes.
- Proves: The blockade cannot be held without losing material, so the pawn queens. The wrong move order lets the king or piece step back in front.
- Checkable with: needs engine line
- Examples: INCkZzSMk98#19, 25w0mYsx_Lk#55, 8EZYSq6c_hg#41

## Defending king blocks the passer's path — 8
- Detect: The defending king stands on a square of the passer's file between the pawn and the promotion square, or reaches one no later than the pawn does. Check whether the candidate king move leaves the path, and whether the attacking king can then shoulder in.
- Proves: With the king in front, the eval stays drawn. Stepping off the path lets the pawn break through.
- Checkable with: needs engine line
- Examples: 358seoKegqA#50, 2jXSWOTKx8M#119, UDDLO-WuOmE#27

## Domination / trapping an enemy piece — 8
- Detect: Generate the legal moves of an enemy knight, bishop or rook (for example a rook blockading a passer). After the candidate move, the piece has 0–1 safe destinations, meaning squares not attacked or adequately defended. Often a pawn push, king move or bishop move removes its last flight square.
- Proves: The piece is lost, or it is paralysed, so zugzwang follows. Without the move, the piece frees itself.
- Checkable with: chess.js only
- Examples: YXz0xSbhY70#70, Oj04sSCzraE#47, dqYU2XP72pM#46

## Two passers far apart overload the king — 6
- Detect: After the move, or after a pawn break plus its forced replies, the mover has two passers separated by at least 3 files, or two connected passers. The single enemy king cannot be inside both squares at once.
- Proves: The defending king cannot stop both, so one pawn queens. A single passer can be blockaded.
- Checkable with: needs engine line
- Examples: 2jXSWOTKx8M#53, 3XUh57mV8a8#25, 2jXSWOTKx8M#116

## Tempo check that displaces the king, then push or capture — 5
- Detect: A check forces the enemy king to a square farther from the passer's path or from a pawn or piece it was guarding (measured by the king's distance before and after). Next move, the pawn advances or the target is captured. Contrast: playing the push or capture first lets the king block or recapture.
- Proves: The check gains the decisive tempo. The wrong move order lets the king hold.
- Checkable with: chess.js only
- Examples: IHjt6amFgyE#32, G1UdMY89U1k#66, 0ipLPOAN_m8#56

## Forced liquidation (winning race or drawn ending) — 5
- Detect: A capture with check, a skewer or a lateral pin (a rook on the same line as a knight with its rook behind) forces a rook trade. Evaluate the result: either a passer becomes unstoppable by the square rule, or a known drawn balance arises, such as equal pawns on one wing.
- Proves: The forced trade decides the game: either a lost pawn race for one side, or a draw saved for the defender.
- Checkable with: needs engine line
- Examples: 358seoKegqA#71, 55gXMP9N5sM#70, U9ZVpNscIGg#68

## Defender holds with checks or rook blockade — 5
- Detect: The defending rook or pieces can give checks from the side or from behind, or can blockade in front of the pawns. A search of check-only lines reaches threefold repetition, or every promotion try is met by a check or capture. The eval stays near 0 despite the material deficit.
- Proves: The extra material cannot be converted. If an attacker's piece covers the checking squares, the drawing idea fails.
- Checkable with: needs engine line
- Examples: K8QMjqu0_MY#26, HAMhInc37gI#28, 0LxFKZyaD-I#18

## Opposite-coloured bishops — 5
- Detect: Each side has one bishop and the bishops stand on different square colours. With no other pieces and a symmetric structure, or no passer, it is a draw. Check whether the defender's bishop plus king control a blockade square in front of each passer on the bishop's colour. Exception: heavy pieces remain, or the passer has support from both front and back.
- Proves: Trading into it throws away the win. Keeping the heavy pieces on breaks the one-colour blockade.
- Checkable with: chess.js only
- Examples: FtTdaYxkDeY#40, Oj04sSCzraE#26, Oj04sSCzraE#67

## Systematic mate: shrinking box / ladder — 5
- Detect: The defender has a bare king, or nearly so. Measure the area the king can reach without crossing attacked squares. Each attacking move either reduces that area or checks. Major pieces alternate checks on adjacent ranks or files, and the sequence ends in mate.
- Proves: Forced mate. Moves that release squares lengthen the win or let the king escape.
- Checkable with: needs engine line
- Examples: 1tbpB-Qrqds#40, -Y5bZoD6TM0#63, Ust1WJO7KQ0#33

## Premature trade or pawn give-away — 4
- Detect: Compare an immediate trade, or the loss of a pawn, with a waiting or improving move. Flag the trade when the eval drops, when the enemy gains connected passers (count them after the line), or when the pawn count falls toward a drawn ending.
- Proves: Keeping pieces and pawns preserves winning chances. The early trade hands over a draw.
- Checkable with: needs engine line
- Examples: 55gXMP9N5sM#65, 4X7vf-KZoo0#57, 358seoKegqA#48

## Fix enemy pawns on the bishop's colour — 4
- Detect: Enemy pawns are blocked or cannot advance safely, and they stand on squares of our bishop's colour. A pawn push may fix them there. Count those pawns attacked by the bishop against their defenders.
- Proves: Fixed pawns become permanent targets for the bishop. Leaving them mobile lets them escape to the other colour.
- Checkable with: chess.js only
- Examples: 898k4qkY0vg#47, SV-y9Ai7QkA#47, SV-y9Ai7QkA#46

## Minor piece cannot stop the passer (wrong colour or rook pawn) — 4
- Detect: Two cases. First, the promotion square, or the path squares, are not of the defender's bishop colour, or a forcing move drives the bishop off the controlling diagonal. Compare the bishop's attacks on the path before and after. Second, a rook pawn on the 6th or 7th rank faces only a knight, whose access squares can be removed by an exchange or deflection.
- Proves: The minor piece physically cannot stop the pawn. The contrast move leaves it on its controlling line.
- Checkable with: chess.js only
- Examples: W8YPj9QMtEs#157, 0ipLPOAN_m8#14, dqYU2XP72pM#41

## Queen vs pawn on the 7th: file decides — 4
- Detect: Material is K+Q versus K+P, with the pawn on its 7th rank and the defending king beside it. Classify the pawn's file: central or knight file, versus bishop or rook file. Look for checks or pins that force the defending king in front of its pawn, after which the attacking king approaches by one step.
- Proves: Against a central or knight pawn the attacker wins by gaining tempi. Against a rook or bishop pawn it is a stalemate draw unless the attacking king is near. A non-checking queen move lets the pawn queen.
- Checkable with: needs engine line
- Examples: NqtT3roFaBs#54, NqtT3roFaBs#56, NqtT3roFaBs#53

## No loose pieces while ahead — 4
- Detect: After the move, count our pieces and pawns that are attacked and have 0 defenders. The candidate reduces that count to 0, while the contrast move leaves one hanging to a fork or double attack.
- Proves: It removes all tactical chances for the defender to win material back.
- Checkable with: chess.js only
- Examples: VeHyQWutHPQ#79, UDDLO-WuOmE#30, dqYU2XP72pM#76

## Rook seizes the open file — 3
- Detect: The rook moves to a file with no pawns of either colour, contesting or driving off an enemy rook on it. From there it can later reach the 7th or 8th rank.
- Proves: The rook gains an infiltration route. Ceding the file leaves it without entry squares.
- Checkable with: chess.js only
- Examples: 1rcEbI44WqE#25, 1rcEbI44WqE#29, 11hlPJYNX_s#36

## Second front against a tied defence — 3
- Detect: Enemy pieces are each the sole defender of a target or the sole blocker of a passer. The candidate creates a new target or passer on the other wing, at least 3 files from the existing weakness.
- Proves: The defender cannot cover both wings, so a pawn falls or an entry square opens.
- Checkable with: needs engine line
- Examples: 2jXSWOTKx8M#123, 2jXSWOTKx8M#124, 3XUh57mV8a8#44

## Pawn guards a pawn or stops a passer — 3
- Detect: The candidate pawn move either defends an attacked friendly pawn diagonally, or controls or blocks the square in front of an enemy passer. Compare the attack maps before and after.
- Proves: The cheapest defender frees the rook or king for active play. The passive alternative lets the passer advance.
- Checkable with: chess.js only
- Examples: 38QzSkFRn4E#23, 358seoKegqA#46, 358seoKegqA#51

## Free the passive piece before pushing — 3
- Detect: Our piece has 2 or fewer legal moves, or is blocked by its own king, pawn or rook. The candidate vacates its line or covers the attack that ties it down. Compare the piece's legal-move count before and after.
- Proves: Activating all pieces before advancing converts the extra material. Pushing first leaves a piece out of play.
- Checkable with: chess.js only
- Examples: 7Tueff34xjA#31, 7Tueff34xjA#50, 7Tueff34xjA#37

## Neutralise counterplay before infiltrating — 3
- Detect: The enemy has a passer or active threats: checks, attacked undefended units, or a passer close to promotion. The candidate blockades or removes it, and only later in the PV does our rook reach the 2nd/7th rank or an open file.
- Proves: Invading immediately allows a swindle or draw. Neutralising the counterplay first converts safely.
- Checkable with: needs engine line
- Examples: 9qWUk9eDpTg#40, 9qWUk9eDpTg#42, EfHnGTCO1s4#48

## Eliminate the key defender / give back material to kill the passer — 3
- Detect: The candidate captures or trades the enemy's sole defender or sole blockader, or sacrifices material to remove the enemy's only passer. Afterwards the enemy has no attackers on key squares.
- Proves: The opponent's counterplay disappears and the rest is routine.
- Checkable with: needs engine line
- Examples: Ust1WJO7KQ0#32, WM0vlYWi33I#15, dqYU2XP72pM#44

## Wrong push gives the king a blockade square — 2
- Detect: We have connected passers. For each candidate push, check whether the enemy king can reach the square in front of the more advanced pawn without being in check from our pieces or pawns.
- Proves: The correct push keeps the pawns self-protecting. The wrong push lets the king blockade them and the game is drawn.
- Checkable with: chess.js only
- Examples: KAH-POAsnyE#11, KAH-POAsnyE#10

## Queen checks keep the king from shelter — 2
- Detect: In a queen ending, the checking move attacks the squares on the enemy king's route to its shelter or to its passer. Afterwards, the king's shortest path to those squares is longer.
- Proves: The king stays cut off and our passer advances. Other moves let it return and draw.
- Checkable with: needs engine line
- Examples: 4X7vf-KZoo0#48, 4e6zHMBUgvg#33

## Rook keeps distance from minor pieces — 1
- Detect: In rook-versus-minor endings, the rook's destination is not inside any knight fork set (rook plus king or another piece) and not on any bishop skewer line. Prefer squares at least 4 squares away along the rook's line.
- Proves: Operating from long range avoids losing material to forks and skewers.
- Checkable with: chess.js only
- Examples: B7r1bgPEyIQ#41

## Rook windmill — 1
- Detect: A rook alternates discovered check with a capture while the enemy king shuttles between 2 squares. Each cycle captures a unit that cannot be recaptured.
- Proves: Each forced shuttle gives up material for free.
- Checkable with: chess.js only
- Examples: UN41NRg5Ul4#17

## Build notes
A two-line comparator of material, mate, king castling and bishop pair sees only the consequences that eventually show up as material or mate. It cannot see the endgame reasons behind them. Blind spots and the simplest detector for each:
(1) Simplify when ahead / premature or wrong trade: material stays equal through the trade, so the comparator sees nothing. Detector: at the end of the line, non-pawn piece count dropped and material lead is at least 1 while the eval held. Also count enemy checks available, and flag 'pieces kept on' when the alternative line has more enemy checks or legal threats. For a wrong trade, classify the resulting ending: a pawn ending, or opposite-coloured bishops (same-colour test on the two bishop squares) with no passers.
(2) King centralisation, key squares and shouldering: compute the king's Chebyshev distance to d4/d5/e4/e5 and to the nearest passer or weak pawn, before versus after, in queenless positions.
(3) Passer creation and advance, multiple passers: passed-pawn test per pawn (no enemy pawns ahead on its file or adjacent files). Report the passer count, the most advanced rank, and the file gap (3 or more) between passers along each line.
(4) Rule of the square / pawn race / king on the path: compare the passer's moves to promotion plus side to move with the enemy king's Chebyshev distance to the promotion square. Add knight-move BFS distance, and a bishop-colour check of the path squares, for minor-piece defenders.
(5) Rook behind the passer / rook on the 7th / open file: static square tests. Rook on the passer's file on the far side with a clear line; rook on the relative 7th rank plus count of attacked pawns; rook on a file with no pawns.
(6) Rook cut-off and king blocks path: BFS shortest legal path for the enemy king to the passer's path squares, avoiding attacked squares, before versus after. An increase means a cut-off. Distance 0 on the path means a blockade.
(7) Zugzwang / triangulation: null-move test, i.e. evaluate the same FEN with the side to move flipped. A large gap means zugzwang. Triangulation: the PV returns the same piece placement with the other side to move.
(8) Stalemate trap: chess.isStalemate() after the contrast move, while the chosen line continues. The mate checker misses it because a stalemate is not mate, and material even looks better for the contrast move.
(9) Domination and loose pieces: per enemy piece, count legal destinations not attacked by us (0–1 means dominated). Per own unit, count units attacked with 0 defenders.
(10) Pile-up on a weak pawn: attacker versus defender counts plus SEE on isolated or backward pawns. Material only changes later, so the comparator misses the cause.
(11) Blockader eviction / tempo check: did the occupant of the square in front of our passer change within 2 plies, and did the enemy king's distance to the path increase after our check?
(12) King shelter / perpetual and defender's checks: enumerate the opponent's checking moves after each step of the line. Zero, or all of them blockable, means the shelter works. A threefold repetition in a check-only search means the defender holds.
(13) OCB draw, fixed pawns on the bishop's colour, Q vs P file type, wrong connected-passer push: static classifiers on piece colours, pawn files and blocked pawns, combined with the eval staying near 0.
Patterns the comparator already partly covers: systematic mating ladders and the windmill, which end in mate or material, and forced liquidations, which end in material. These still need the box-area or king-distance metric to explain why the line works.