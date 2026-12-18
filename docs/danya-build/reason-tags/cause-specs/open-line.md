# Cause computer spec — open-line
538 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Heavy piece takes an open or half-open file — 51
- Detect: Classify each file by pawn content: open means no pawns, half-open means only enemy pawns. The pattern fires when the move puts a rook or queen on such a file that it did not stand on before, castling included. Score it higher when: (a) it is the only open file, or the opponent could occupy it next move; (b) no enemy heavy piece is on that file; (c) the piece's ray along the file hits an enemy pawn, piece or king, directly or through one blocker. Contrast: a move that leaves the rook on a file containing its own pawn.
- Proves: The rook or queen gains mobility along the file, a route to entry squares, and pressure on a target. The alternative leaves it passive and lets the opponent claim the file first.
- Checkable with: chess.js only
- Examples: -Am8glebGwQ#13, PACqm__Sne8#33, XvyJvuj8NdM#49

## Pawn lever or sacrifice opens a file at the castled king — 51
- Detect: The enemy king is castled; take the king's file plus or minus one. The mover pushes a pawn into contact with an enemy shelter pawn (f4/f5, g4/g5, h4/h5/h6, or b4/c4 against a queenside king), or sacrifices a pawn or piece on a shelter pawn. Play out the forced or engine continuation. The pattern fires when one of those files loses all of the mover's pawns or the defender's shelter pawn, and the mover has a rook or queen on that file or one move from it. Contrast: a push that leaves every king-adjacent file closed.
- Proves: The sequence creates a lane into the king shelter. The engine line shows checks, mate, or a decisive gain that outweighs the material spent. A slower plan gives the defender time to keep the file shut.
- Checkable with: needs engine line
- Examples: 25w0mYsx_Lk#34, Gti01VN0zXA#33, VOQ7DlsATuc#10

## Pawn move opens or closes a line for own bishop or queen — 40
- Detect: For every friendly bishop and queen, compute the diagonal attack set before and after the move, including any forced exchange. The pattern fires when a pawn leaves a diagonal or is exchanged off it and the ray grows by 2 or more squares, or newly reaches the enemy king zone, an enemy piece, or forms a queen-bishop battery. Fianchetto setups count. The negative form is a friendly pawn stepping onto the diagonal and shrinking the ray, for example f4 blocking Qd2-h6.
- Proves: The move activates the bishop or queen toward a target and the engine line shows the tactic that follows. The contrast keeps the piece buried, or blocks the line with one's own pawn.
- Checkable with: chess.js only
- Examples: 1GSLXUHTrzc#14, C6vYlx-lS6g#113, J4WzTSR3hmo#48

## Capture or recapture chosen to open a file for own rook — 39
- Detect: At a capture, list every legal recapture: each pawn capture and each piece capture. For each, count the mover's pawns on the files involved afterwards. The pattern fires when the chosen option takes a file from 1 or more own pawns to 0 (half-open or open), the mover has a rook or queen on that file or one move away, and the file points at a target such as an enemy pawn, f7/f2, or the king's file. The alternative recapture leaves the file closed. A structural cost, such as an isolated or doubled pawn, may be accepted. Move-order variant: capturing first guarantees that a file opens against a weak pawn.
- Proves: The exchange is played for the line, not for material. The heavy piece uses the new file in the engine line, while the other recapture gives it nothing to attack.
- Checkable with: chess.js only
- Examples: -Am8glebGwQ#28, 55gXMP9N5sM#31, ZlIq20_wnho#21

## Opening a central file against an uncastled king — 30
- Detect: The enemy king is on e1/e8 or d1/d8, or has lost castling rights, or the enemy has developed at least 2 fewer minor pieces than the mover. The move is a pawn break, capture or sacrifice that removes the last pawn, or a blocking piece, from the c-, d-, e- or f-file or from the king's own file. Afterwards a friendly rook or queen on that file sees the king, or a piece pinned to it, or reaches the file in one move.
- Proves: The development lead becomes direct contact with the king through checks and pins before the king can castle. A quiet alternative lets the opponent finish development and castle.
- Checkable with: needs engine line
- Examples: -Am8glebGwQ#12, J4WzTSR3hmo#14, RSZfxqk9wNc#7

## Doubling or battery on a file — 29
- Detect: After the move, two or more friendly rooks or queens stand on the same open or half-open file with nothing between them. Count friendly attackers against enemy defenders on the first enemy unit on that file, or on the 7th/8th-rank entry square. The pattern fires when attackers exceed defenders, or when the doubling happens before the opponent can double. A queen stepping off the file so the rooks can stack also counts.
- Proves: Outnumbering the defenders on the file wins the target or permanently wins the file. Trades on the file then favour the doubled side. A single rook can be challenged and exchanged off.
- Checkable with: chess.js only
- Examples: C14ui8o_esM#22, IloLuuXW7lE#66, S-ZY3NtFO20#10

## Pawn move weakens a diagonal toward own king — 21
- Detect: A pawn moves off a square on the diagonals a2-g8, a7-g1, a1-h8, h1-a8, e1-h4, e8-h5, a4-e8 or b5-e8 that lead to the mover's king or a valuable piece. Afterwards, every square between that target and an enemy-reachable square on the diagonal is empty, and an enemy bishop or queen can reach the diagonal in one move. The pattern also fires if the mover has no bishop of that square colour left to cover the diagonal.
- Proves: The move opens a line to the king, and the engine line shows the punishment: a check that stops castling, a pin, or a material win. The contrast pawn move keeps the diagonal covered.
- Checkable with: chess.js only
- Examples: 0ipLPOAN_m8#20, 5MAKlJpkpsg#30, IloLuuXW7lE#4

## Blocking or guarding the enemy's open line — 18
- Detect: An enemy rook, queen or bishop has a ray along an open file or diagonal toward the mover's king, an entry square, or a target. The move does one of three things: places a piece or pawn on an intermediate square of that ray; keeps a threatened file closed by declining a lever capture or adding a blocking pawn such as ...h5 or ...g6; or puts its own rook on the file to guard the key squares. Measure the enemy piece's ray before and after.
- Proves: Cutting the ray or guarding the file stops the enemy's infiltration or attack. Leaving the line open, or capturing the lever, lets the attacker in.
- Checkable with: needs engine line
- Examples: 898k4qkY0vg#31, Gti01VN0zXA#46, UiNSl_OnvDQ#45

## Capture that opens a file for the opponent — 18
- Detect: The candidate capture is answered by a pawn recapture or exchange, for example Bxc6 bxc6 or Nxf3 gxf3, or the capture itself clears a file. Afterwards a file is open or half-open for the opponent. Count the moves each side needs to put a heavy piece on that file: the pattern fires when the opponent's heavy piece arrives first, or when its ray hits the mover's pawns or king. Also fires when the mover is behind in development and the newly opened file runs toward the mover's own king.
- Proves: The capture that looks free hands the opponent an attacking file or a 7th-rank entry. The alternative keeps that file closed or under the mover's control.
- Checkable with: needs engine line
- Examples: KwbAHRLJ1RY#38, WM0vlYWi33I#17, 9JUlD51s6zE#17

## Keeping or contesting control of an open file — 12
- Detect: An open file is the critical one, for example the only open file. Before and after the move, record which side has a heavy piece on the file and who controls its entry squares on the 7th/8th or 1st/2nd rank. The pattern fires for: a rook placed opposite the enemy rook as a trade offer; a recapture that keeps a heavy piece on the file; a move covering the entry square. The negative form is a move after which the mover has no heavy piece on the file and an enemy rook can occupy it next move.
- Proves: File ownership decides future invasion. Contesting forces the opponent to trade or retreat, while ceding the file gives the opponent its entry squares.
- Checkable with: chess.js only
- Examples: 1GSLXUHTrzc#41, bXAHcPB2hEk#29, SXsVWpN8e1A#38

## Rook placed on a file before it opens — 12
- Detect: A rook or queen goes to a file that is currently closed, or a quiet move attacks the pawn blocking that file. In the next 1 to 3 plies of the engine line, or after the opponent's natural freeing break, a pawn on that file is exchanged. The pattern fires when the heavy piece's ray then reaches the enemy king, a pinned piece, or a weak pawn.
- Proves: The preparatory move makes the coming pawn exchange work for the mover and punishes the opponent's break. Without the rook already in place, the same opening of the file is harmless.
- Checkable with: needs engine line
- Examples: JKxlT73xpYo#16, Ov4J-FZWoQg#7, Z4WjtjMl3j8#8

## Bishop or queen posted on the long diagonal — 8
- Detect: A bishop or queen lands on a1-h8 or h1-a8, for example by fianchetto to b2, g2, b7 or g7, or Qa1. Measure the ray length and what it hits: an enemy piece, the corner king zone (f6, g7, g2, b7), or an x-ray through one blocker. Contrast: a move that leaves the diagonal or blocks it with one's own piece.
- Proves: The piece exerts lasting pressure along the longest line. Other squares give a shorter ray and no target.
- Checkable with: chess.js only
- Examples: rqPeGKVPbA#50, 7f2sPY2U204#24, 9qWUk9eDpTg#37

## Half-open f-file aimed at f7/f2 — 7
- Detect: The mover has no f-pawn. A friendly rook or queen is on the f-file with a clear ray to f7 (or f2 for Black), and the enemy king is on e8/g8 (or e1/g1). The pattern fires when the move creates or uses this alignment. Contrast: a move that keeps the mover's own f-pawn on the file.
- Proves: The heavy piece pressures the weakest square next to the enemy king.
- Checkable with: chess.js only
- Examples: V4lW-6f56Cg#1, UiNSl_OnvDQ#4, SDIQje8v5SY#26

## X-ray or battery aligned at the king — 7
- Detect: A queen with a rook or bishop, or a single heavy piece, stands on a file or diagonal with at most one unit between it and the enemy king or a valuable piece. Typical cases are Q+R on the h-file and Q+B on the long diagonal. Mirror case: the mover's own heavy piece sits exposed on an open line facing an enemy heavy piece, and moving it off that line removes the target.
- Proves: The aligned line produces a later winning break, discovered attack or pin. The defender's best move is to step off the exposed line.
- Checkable with: needs engine line
- Examples: BzN6MEleBlQ#10, JEMVGw2WdCE#10, NqtT3roFaBs#11

## Castle away from your own half-open file — 3
- Detect: The mover has a half-open file on one wing, for example after ...gxh6. Castling to the opposite wing puts the king off that file and lets a rook reach it. Contrast: castling onto the side of the half-open file.
- Proves: The half-open file becomes an attacking lane rather than a hole next to one's own king.
- Checkable with: chess.js only
- Examples: 4GIsh7cTsHc#42, 4GIsh7cTsHc#29, 6uFhzy3VnXA#84

## Rook penetrates to the 7th rank via the open file — 3
- Detect: A rook on an open file can legally move to the opponent's second rank next move, and that entry square is not attacked by any enemy unit. Defensive form: a move that covers the entry square or trades off the rook that would invade.
- Proves: The file matters because it leads to the 7th rank, where the rook hits pawns and confines the king. Covering the entry square removes that value.
- Checkable with: chess.js only
- Examples: HAMhInc37gI#8, HAMhInc37gI#12, H0Fln-ujA3w#24

## Enemy queen harassed on the open c-file — 3
- Detect: The c-file is open or half-open for the mover, and the enemy queen is on c6, c7 or c8. A friendly rook is on c1/d1, or can get there, hitting the queen directly or through one blocker. Enumerate the queen's retreat squares and check whether each one is attacked or can be hit with tempo.
- Proves: The rooks gain tempo after tempo against the queen, which is the compensation for a gambit pawn.
- Checkable with: needs engine line
- Examples: G1UdMY89U1k#1, G1UdMY89U1k#2, GwJ8yk2hsT8#19

## Self-blocking your own line — 3
- Detect: The move puts a friendly piece on an open file or diagonal in front of a friendly rook, queen or bishop, and the ray of the piece behind it shrinks. Timing variant: the engine shows that keeping the file closed for now is better than opening it, because opening it gives the defender lateral defensive moves.
- Proves: The blocker throws away the main asset; for example, the enemy king escapes. A move that keeps the line clear preserves the pressure.
- Checkable with: chess.js only
- Examples: -Am8glebGwQ#41, C6vYlx-lS6g#43, Gti01VN0zXA#32

## Rook-pawn lever opens the rook file — 2
- Detect: The mover pushes an a- or h-pawn into contact with an enemy pawn, with a friendly rook already on that file and no enemy rook on it. After the exchange the file is open, and an enemy pawn left behind on it (for example a3) can be fixed as a target.
- Proves: The lever produces an open file under the mover's control plus a fixed target.
- Checkable with: chess.js only
- Examples: IloLuuXW7lE#46, KwbAHRLJ1RY#31

## Departing piece unblocks a line — 2
- Detect: A piece leaves a file or rank, or an enemy piece is driven off it. The ray of a friendly rook or queen along that line then extends to new squares or reaches a target, such as the 2nd rank or a pawn on the file.
- Proves: The retreat or vacating move opens a lane for the heavy piece behind it.
- Checkable with: chess.js only
- Examples: 0ipLPOAN_m8#10, 1AMYr01rkHE#56

## Build notes
A comparison of material, mate, king castling status and the bishop pair at the end of two engine lines CAN see the result of the king-attack patterns only when they end in mate or a material win (the lever or sacrifice at the castled king, central opening against an uncastled king, harassing the queen on the c-file). Even then it misses the reason, which is that a file opened. Castling status partly captures the uncastled-king case. Everything else is invisible, and here is the simplest detector for each.

1) Heavy piece on an open file, and Doubling: write a fileType(color, file) function returning open, half-open or closed from pawn counts. Count, for each side, rooks and queens standing on non-closed files. Compare that count at the end of each line. For doubling, also count same-file heavy pairs with an empty gap between them.

2) Capture or recapture that opens a file for oneself or for the opponent: diff the fileType of every file before and after each pawn capture in the line. Note which side gets a half-open file, and whether that side has a heavy piece on it or one move away.

3) Lever at the castled king, and opening a central file against an uncastled king: kingFileOpenness. For the files from the king's file minus one to plus one, count the defender's shelter pawns and attacking heavy pieces with a clear ray. Compare the two lines; this explains the eval swing even before mate appears.

4) Own bishop or queen diagonal opened, Long diagonal posting, Weakened diagonal to own king: sum the diagonal ray lengths of bishops and queens with a simple sliding-ray function on the chess.js board. Flag any ray that reaches enemy king-zone squares. For weakening, count the empty, enemy-reachable diagonal squares adjacent to one's own king.

5) Keeping or contesting file control, Ceding the file, Penetration to the 7th: for each open file, record which side has the only heavy piece on it. Check whether the 7th/2nd-rank square on that file is reachable by a rook and attacked by no enemy unit (use chess.js attackers or isAttacked).

6) Blocking or guarding the enemy's line, Self-blocking, Departing piece unblocks: measure the enemy's (or one's own) heavy-piece ray length toward the king or target before and after the move. A drop for the enemy is a block, a drop for oneself is a self-block, and a gain for oneself is an unblock.

7) Half-open f-file at f7: check for no own f-pawn, a heavy piece on the f-file, and a clear ray to f7/f2 with the enemy king on e- or g-file.

8) Rook prepared on a closed file, and X-ray or battery at the king: count rays with exactly one blocker from a heavy piece to the king or queen. Track whether that blocker is removed within 3 plies of the line.

9) Castle away from own half-open file: compare the king's file against the files where fileType is half-open for oneself.

10) Rook-pawn lever: run the file-diff from detector 2 on the a- and h-files, conditioned on the mover having a rook on that file and the opponent having none.