# Cause computer spec — king-safety
970 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Pawn push weakens own king shield — 45
- Detect: The move pushes a pawn on the f, g or h file (or a, b or c after long castling) on the wing where the mover's king stands or can still castle. Compare the position before and after the push. (1) Count king-zone squares that no own pawn can cover any more. These are permanent holes, for example f3/h3/f6/h6 or g5. (2) List diagonals or files toward the king that are newly open, such as e1-h4 after f3, a7-g1, or g3/h3. (3) Check whether an enemy pawn can reach contact with the advanced pawn within 2 moves (a hook, e.g. g5 against h6, h5 against g6, a3/b4). Raise the danger score for each enemy piece that can reach a hole or new line within 2 moves: a queen check on h4/h5, a bishop of the hole's colour, or a knight. Raise it further if the push blocks or loses the mover's bishop of that colour.
- Proves: The push is bad when enemy pieces or pawn levers can use the new holes, lines or hooks, for example an immediate Qh4+ or a pawn hitting h6. The same push is harmless when no enemy piece of the right type or colour can get there. Contrast moves are developing a piece, pushing a different pawn, or pushing two squares (h5 instead of h6) so there is no hook.
- Checkable with: chess.js only
- Examples: 3knyQ8z7lrQ#21, A-HTpnOfVcE#2, Gti01VN0zXA#12

## Castling prevented: transit square attacked or rights lost — 33
- Detect: The king is still on e1/e8. Read the castling flags in the FEN. After the move, either O-O or O-O-O is no longer among chess.js legal moves, or a castling flag has been cleared. Causes include an enemy piece attacking a transit square (Ba3 or Bc5 hitting f8/g1, a queen on the b6-g1 diagonal, Qh3 hitting f1), a check on the e-file or the a4-e8/h5-e8 diagonal, or a forced king or rook move. Also check whether the pawn move that would chase the controlling piece away is legal and safe. Castling by hand counts as prevented too: a pawn on h6/h3 controls g7/g2, so the king cannot walk Kf8-g7.
- Proves: The move keeps the enemy king in the centre and its rooks disconnected. The contrast move, such as a pawn grab or a queen trade, lets the opponent castle next move and consolidate. A self-inflicted case also counts: a move that gives up one's own castling rights (Rf1, or Ke7 instead of blocking the check) helps the opponent.
- Checkable with: chess.js only
- Examples: H0Fln-ujA3w#12, Ov4J-FZWoQg#33, WM0vlYWi33I#58

## Uncastled king facing open central files — 29
- Detect: The king is on e1/d1/e2 or e8/d8 after about move 10, with queens on the board. The d-file or e-file is open (no pawns) or semi-open toward the king. An enemy rook or queen is on that file or can reach it in one move. Count the enemy minor and major pieces already developed, and count the own pieces that still stand between the king and castling. Compare the number of moves needed to castle with the number of enemy forcing moves available.
- Proves: Checks, pins and forks along the open file hit the king. The engine line after the contrast move shows material loss or a mating attack. The move that castles or steps off the file (O-O, Kc1, Kf8) removes these tactics. If the enemy has few developed pieces, the central king is acceptable.
- Checkable with: needs engine line
- Examples: Di-5aO2lddU#5, 8L-cDJJBbxc#52, NkfhN1_sC4E#19

## King flight squares and mating net — 28
- Detect: Count the king's legal moves, plus unattacked squares within 2 king steps. A square counts as lost if it is attacked (chess.js attack test) or occupied by an own piece. Compare this count before and after the move. Flag positions where the count is 0 or 1 and the checking side still has a follow-up check or mate threat, and no interposition is available that is safe (the blocking square has defenders ≥ attackers). Flag moves that seal an escape square, such as h4 covering g3, or that open one, such as Qe7 vacating d8 or Kb1 gaining a2. When a king in check has 2 or more legal squares, compare the engine line after each one.
- Proves: An attack wins only while the escape squares stay sealed. A check that does not reduce the flight count is aimless. A defensive move that opens a flight square refutes the attack. The correct king square avoids the mating line that follows the other square.
- Checkable with: needs engine line
- Examples: 4ajr7LFi170#22, 5EzQZ6y0shc#36, W8YPj9QMtEs#148

## Castling side vs open files, hooks and pawn storm — 27
- Detect: For each castling side, look at the target squares and the adjacent files. Count: (a) files that are open or semi-open toward that king, for example the c-file after O-O-O or the b-file after bxc3; (b) enemy rooks or queens on those files, or 2 moves or fewer away; (c) enemy pawns that can reach contact with the shield pawns within 2 moves (hooks, or a storm such as g4/h4 or a3/b4 when the enemy king is not on that wing); (d) enemy pieces that can reach the king zone within 2 moves (Qh4, Bh6, Ng5, Qa4 with Nb5); (e) the number of intact shield pawns. Score both wings and compare.
- Proves: Castle on the wing with fewer open lines, hooks and attackers. Castling into a semi-open file or pawn hooks gives the opponent a ready-made attack. With opposite-side castling, the side whose pawns can storm without stripping its own king is favoured. Sometimes the right order is to remove the key attacker first and then castle.
- Checkable with: chess.js only
- Examples: C14ui8o_esM#11, IEnsliJAt3U#18, ecbOBKL_hos#7

## Fianchetto / colour-complex bishop guarding the king — 24
- Detect: The king is castled next to a g3/g6 (or b3/b6) pawn, or its zone squares are mostly one colour. Find the own bishop of that colour. Flag a move that trades it (Bxc3, or the enemy's Bh6xg7 battery with Qd2), captures with it far away, or drives it off the long diagonal. Afterwards, count the squares f3/h3/f6/h6 and the long-diagonal squares next to the king that are attacked by the enemy and defended by no friendly pawn or bishop. Raise severity if the enemy still owns a bishop of that colour, or if the enemy queen can reach h6/h3/g7 within 2 moves. A related case: f7/f2 attacked by 2 or more pieces while defended only by the king.
- Proves: Without the bishop, the holes around the king cannot be covered and enemy pieces settle there, for example mate on g7. Keeping the bishop, returning it to g7, playing h6 to stop Bh6, or castling so the rook defends f7 keeps the complex guarded. Capturing the enemy's attacking bishop removes the danger.
- Checkable with: chess.js only
- Examples: 55gXMP9N5sM#48, IHjt6amFgyE#63, SV-y9Ai7QkA#40

## Attackers vs defenders in the king zone — 24
- Detect: The king zone is the king square, the adjacent squares, the shield pawns, and key squares 2 ranks ahead (g5/h2/f2/g7). Count enemy pieces attacking zone squares, or able to reach them within 1-2 moves, and count own defenders. Compare these counts per square after each candidate move. Flag moves that add an attacker (Bd3 aiming at h7, Qg3, a rook lift to h3/h6, Ng5) or that remove or deflect a defender (a queen leaving c7 where it guarded g7). Flag defensive moves (Nf3, Ne4, Qh2, Be4) after which every targeted square has defenders ≥ attackers.
- Proves: The attack breaks through when attackers outnumber defenders on an entry square. The defence holds when no entry square is short of defenders. A slower contrast move gives the defender time to bring a piece over.
- Checkable with: chess.js only
- Examples: -FRuDd_oXz4#76, Gk7MNomOOSA#24, bRMHNmDMLqw#21

## Back rank without luft — 20
- Detect: The king is on its first rank, and every square in front of it is occupied by its own pawns or attacked, so the king has 0 flight squares off the back rank. An enemy rook or queen is on that rank or can reach it, possibly after one defender leaves. The entry squares are covered by at most one defender. To test, pass the move or remove the defender, then check for a mate-in-1 or mate-in-2 along the back rank. Good moves are a luft pawn move (h3/g3/h6/g6), a king tuck such as Kh1, or keeping a guard on the entry square.
- Proves: The luft or guarding move removes a concrete back-rank mate, or a check that would otherwise come with tempo. The contrast move, such as pushing a passer or moving the defender away, allows mate in the engine line. As the attacker, choose the move order that denies the defender time to make luft.
- Checkable with: needs engine line
- Examples: 7Tueff34xjA#49, FtTdaYxkDeY#43, Z4WjtjMl3j8#10

## Prophylactic king move off checking and fork lines — 20
- Detect: For the king's square, list every enemy check reachable within 1-2 moves: queen, bishop or rook checks along diagonals, files and ranks, and knight checks. Mark the checks that also attack an undefended own piece (check + fork) and the pins on the king. A candidate king move (Kh1, Kh2, Kb1, Ka1, Kh8, Kg2) or a block is good if afterwards this list is empty or no longer contains a fork. Compare it with the alternative square, which still allows a check (e.g. Ka2 allowing Qb3+, or Kf2 allowing a knight fork).
- Proves: The king move removes checks that would gain tempi, win a loose piece, or start a perpetual. It is cheap insurance. A typical case is Kb1 stepping off a c-file that is about to open after long castling.
- Checkable with: chess.js only
- Examples: -Y5bZoD6TM0#61, F7UDk49ESWs#7, JEMVGw2WdCE#16

## Perpetual check vs safe hiding square — 18
- Detect: Generate the checking moves recursively to a limited depth for the side attacking the exposed king. For each king reply, test whether a square exists from which no further check is legal. If every branch only repeats positions (chess.js repetition detection), it is a perpetual. Also flag king replies that walk into a fork, or that drive the king forward into the opponent's half where it gets attacked again.
- Proves: A king is concretely weak only if the checks never stop. If a shelter square exists, the checks are harmless and the advantage stays. The correct move either removes the perpetual or walks the king to the shelter. The contrast move allows the draw or a new attack.
- Checkable with: needs engine line
- Examples: K8QMjqu0_MY#15, YXz0xSbhY70#42, 8QxDmN_BMaU#21

## Capture or sacrifice that wrecks the pawn cover — 17
- Detect: The attacker captures on or next to a shield square: Bxh6, Bxf6 answered by gxf6, Nxf7, Bxg6, Bxf2+, a pawn lever (f6, h4-h5, g4), or a pawn planted on f6/f3. Compare before and after the capture: count the defender's pawns on the shield squares, the open or half-open g/h files beside the king, the enemy queen, rook or bishop lines entering the king zone, and any loose, isolated pawn left in front of the king. Also count the defender's minor pieces within 2 squares of the king. If few defenders are nearby, the sacrifice is more likely to work.
- Proves: The material given up is justified because the shield is permanently broken. The new lines and the loose pawn become lasting targets. The same sacrifice fails when defenders are nearby. A capture elsewhere leaves the shield intact.
- Checkable with: needs engine line
- Examples: 4ajr7LFi170#8, JKxlT73xpYo#39, QJ3YfBMrVls#4

## King safety before material / consolidation — 12
- Detect: A material grab is available (pawn on b2 or f6, a promotion, a developing capture). At the same time the own king has a concrete liability: a shield pawn attacked (e.g. a2 hit by a queen on a5 with the king on c1), the king uncastled, enemy checks available, or a defender missing. Compare the engine line after the grab with the line after the safety move (Kb1, O-O, a queen returning to the zone, Nc1 guarding a2).
- Proves: The engine shows the grab allows an attack, a perpetual, or the loss of the shield pawn. The safety move kills the counterplay so the existing edge converts.
- Checkable with: needs engine line
- Examples: XvyJvuj8NdM#63, Ov4J-FZWoQg#17, U7pqt57VwuU#20

## Exposed king harmless without enemy attackers — 11
- Detect: The king's shield is weakened or the king stands on an open line. However, the number of enemy non-pawn, non-king pieces that attack, or can reach within 1-2 moves, any square within 2 squares of the king is 1 or less, or the enemy queen is off the board.
- Proves: Weaknesses or a pawn storm without pieces to support them carry no risk. The pawn push, king walk, material grab or queen trade is fine. Extra prophylactic moves waste time.
- Checkable with: chess.js only
- Examples: 0ipLPOAN_m8#32, OTPaZw39P-8#56, U7pqt57VwuU#26

## Queen trade vs keeping queens by king-safety balance — 11
- Detect: Compute a king-weakness score for both sides: missing shield pawns, open files next to the king, king in the centre, and the attacker count in the zone. Detect an available queen exchange, or a move that closes the centre (e.g. d5). If one side's score is clearly worse, that side wants the queen trade. After the trade, mate threats against that king drop to zero, and its central or active king position becomes acceptable (e.g. Kc7 behind a c6 pawn).
- Proves: The side with the weaker king should trade queens. The side with the safer king should avoid the trade, keep its queen on an attacking square and keep lines open. Trading or closing the centre throws away the attack.
- Checkable with: chess.js only
- Examples: KwbAHRLJ1RY#12, IloLuuXW7lE#16, Q0CTfDwnd3A#37

## Manual castling / king walk to f7-f8-c7-f2 — 6
- Detect: The king has moved without castling: Kf7, Kf8, Ke7, Kc7 or Kf2. Check whether the new square, or the squares it must still cross, can be hit by an enemy knight in 1-2 jumps (Ng5 against f7) or by a bishop diagonal (Ba3 against f8/g7). Check whether a rook can reach the back-rank square the king vacated. Check whether queens are on the board, and whether the enemy queen's checking squares are covered.
- Proves: The king walk is sound when queens are off or no minor piece can reach its route. It fails when a knight check or a diagonal attack arrives in time. Diverting a piece to grab material (Bxb2) can be wrong because it frees the attacking bishop.
- Checkable with: needs engine line
- Examples: NqtT3roFaBs#7, MmF7dhysiAQ#30, KwU9YZOZkQU#78

## Castle now to defuse a central fork or check — 6
- Detect: With the king on e1/e8, list the enemy moves that give check or fork the king together with another piece (Ne6, a check on the a4-e8 diagonal). Play O-O and list them again. Flag when that list goes from non-empty to empty.
- Proves: Castling neutralises the tactic without touching the attacking piece. A developing or greedy contrast move leaves the fork or check alive.
- Checkable with: chess.js only
- Examples: R2skmBe07aQ#6, U9ZVpNscIGg#9, SDIQje8v5SY#9

## Central king safe behind a closed centre — 5
- Detect: The king is on e1/e8 and the d and e files are blocked by interlocked pawns. No open or semi-open central file faces the king, no enemy check is reachable within 2 plies, and at least one castling flag is kept.
- Proves: Delaying castling costs nothing and keeps the choice of wing, or allows an h-pawn advance. Castling early commits to a wing that the opponent can then target.
- Checkable with: needs engine line
- Examples: 24yObE8SLzY#22, 3knyQ8z7lrQ#39, 4Y88u0Qjd5s#11

## Block the check instead of moving the king — 2
- Detect: The side to move is in check from a bishop or queen along a line, and a legal interposition exists (Bd2, ...Qd7). Compare the castling flags after the block with those after the king move (Kf1, Ke7).
- Proves: The block keeps castling rights and a future sheltered king. The king move loses castling forever and leaves the king in the centre.
- Checkable with: chess.js only
- Examples: bFLEuc7G7YA#19, bFLEuc7G7YA#98

## Build notes
Existing comparison (material, mate, king castled yes/no, bishop pair) is blind to these. Simplest detectors: (1) Pawn-shield push: diff the shield pawns on the king's file ±1 within 2 ranks. Holes = zone squares with no own pawn on an adjacent file behind them. Add the newly opened ray from the king square plus a check of whether an enemy queen/bishop has a legal move onto that ray. (2) Castling prevented: compare the FEN castling flags and the presence of O-O/O-O-O in chess.js moves() between the two lines. If they are illegal only because of check, use isAttacked() on f1/g1/d1/c1. The castled yes/no flag misses 'can no longer castle'. (3) Central king with open files: king on d/e file of rank 1/8 (or 2/7) with no pawns on its file or the adjacent central file, and an enemy rook or queen that can attack that file in 1 ply. (4) Flight squares: count legal king moves (moves({piece:'k'}) on a FEN with the side to move flipped) in the final positions of both lines. A mate check only sees the end result, not 0-1 flight squares. (5) Castling side: for each wing, count open/semi-open files at c-file±1 or g-file±1, plus enemy pawns within 2 ranks of the shield on those files. (6) Fianchetto / colour complex: is the own bishop of the colour of f6/h6 (f3/h3) alive, and are those squares attacked by the enemy and not covered by own pawns? The bishop-pair metric only sees the count, not which colour or role. (7) Attackers vs defenders: for each zone square, compare the attacker count from both sides using chess.js attacks (or a custom attackers() over pieces), and sum where enemy > own. (8) Back rank: king on rank 1/8, forward squares occupied by own pawns, and an enemy rook/queen with a clear path to that rank. Null-move the position and search for mate-in-1 with a 1-ply legal-move scan. (9) Prophylactic king move: enumerate the opponent's checking moves (moves() filtered by '+') in both lines after one null move, and flag checks that also hit an undefended piece. (10) Perpetual: look for threefold repetition (isThreefoldRepetition/isDraw) or a run of 6+ consecutive checks in the PV. A material comparison sees only equality. (11) Shield-wrecking capture: count shield pawns before and after, plus doubled or missing pawns on the g/h files. Material shows only the loss, not the compensation. (12) Safety vs material: compare the evaluation of both lines, then attribute the gap to the shield/flight/checks metrics above. (13) Harmless weakness / queen trade: count enemy non-pawn pieces within 2 moves of the zone, and check whether queens are on the board. Use this to scale all the weakness scores toward zero. (14) Manual king walk / block vs king move: castling-flag diff, plus knight-jump distance from enemy knights to the king's new square. (15) Castle-now: diff of enemy checks and forks before and after O-O. Closed centre: d/e files have opposing pawns blocked face to face. The patterns about king-zone attack pressure (6, 7, 9, 13) all reuse one shared zone-attack function.