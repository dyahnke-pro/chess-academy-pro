# Cause computer spec — plan
1184 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Pile attackers on a fixed weak pawn — 44
- Detect: Pick a target enemy pawn that no friendly pawn can defend. This covers isolated pawns (no own pawns on adjacent files), backward pawns (adjacent own pawns are already further advanced), and blockaded pawns (a piece stands on the square in front). Count our attackers on it, including x-rays through our own batteries such as doubled rooks or queen behind bishop. Count its defenders too. The move qualifies if it raises attackers minus defenders, or brings attackers level with or above defenders. It also qualifies if it keeps a blockader in place, or makes a defender tied, meaning that if the defender moves the pawn falls to an exchange.
- Proves: Pressure grows until the pawn falls or enemy pieces are stuck guarding it. A contrast move leaves the count unchanged, or lets the pawn advance or gain a defender.
- Checkable with: chess.js only
- Examples: 1AMYr01rkHE#11, C14ui8o_esM#10, mCzuNeWLYBs#10

## Pawn storm toward the enemy castled king — 35
- Detect: The enemy king is castled on a wing. Our own king is on the other wing, or the centre is locked with head-to-head central pawns. We push a pawn on a file within 2 files of the enemy king. Signals: its rank distance to the enemy shield pawns shrinks. It makes contact with a shield pawn or a hook pawn (a lever or a ram). It attacks a defending minor piece, as g5 hits Nf6. Or it forces a shield pawn off its home square, and lines then open toward the king.
- Proves: The push creates contact points and opens files toward the king, and it drives defenders away. A quiet move on the other wing leaves the king's shelter intact.
- Checkable with: chess.js only
- Examples: B7r1bgPEyIQ#22, Gti01VN0zXA#25, VOQ7DlsATuc#4

## Prepare a pawn break by fixing the count on the break square — 32
- Detect: Name a break push, such as d5, f4, b5 or e5. Run a static exchange evaluation (SEE) on the break's destination square twice: once in the position without the candidate move, once after it. The candidate qualifies if the break loses material or leaves a piece hanging before, and is safe or favourable after. Ways to achieve this: add a supporter, remove an enemy controller, clear a blocking piece (as Ne2 frees the f-pawn), or first place a rook or queen on the line the break will open.
- Proves: The quiet move makes the break playable next. The immediate push, used as the contrast move, loses a pawn in the exchange sequence, or opens lines before our pieces can use them.
- Checkable with: chess.js only
- Examples: PSQS88VdZU#6, 6uFhzy3VnXA#7, EfHnGTCO1s4#33

## Raise attacker count on the enemy king zone — 25
- Detect: The king zone is the enemy king's square plus its adjacent squares, together with key squares nearby (g5, h5, h6, f6, h3 and similar). Count our pieces attacking the zone and the enemy pieces defending it. The candidate move, or a multi-move route such as a queen to h4 or Nf1-e3-g4, qualifies if it raises our attackers, or attacks a key defender so that it must leave. The reverse case refutes an attack: if defenders stay greater than or equal to the attackers we can bring, the attack is unsound.
- Proves: Mating or material threats appear in the engine line only once attackers outnumber defenders. Moves that leave the count unchanged are too slow.
- Checkable with: needs engine line
- Examples: Qe6L7y3bdjM#30, f5V0W6btKdY#0, k4T6TJGOSA0#17

## Reroute a piece toward a goal square — 17
- Detect: Choose a goal square: an outpost, a square near the king, or a square that controls a key point. Find the shortest path for the piece to reach it, avoiding squares where it can be captured unfavourably. The move qualifies if it shortens that path or is the only first step of it, even when it retreats or briefly lowers mobility. The route is valid only if every intermediate square is safe. A second effect counts too: the move unblocks one of our pawn levers, as Nd2 frees f4.
- Proves: A backward or quiet move is justified because the piece arrives somewhere stronger. Leaving the piece where it is never reaches the goal.
- Checkable with: chess.js only
- Examples: 5EzQZ6y0shc#66, PSQS88VdZU#4, n781_V5I0ac#25

## Simplify when ahead / favourable queen trade — 16
- Detect: The material balance favours the mover, or a trade leaves a lasting target. The move offers or forces a trade: a defended piece attacks the enemy queen, or the pieces are mutually attacked. In the engine line, the count of non-pawn pieces drops while our material lead is kept. Alternatively, after the trade a rook gains an open or half-open file aimed at a weak pawn.
- Proves: With fewer pieces the opponent has fewer counter-chances, and the extra material or the target decides the game. Keeping queens on leaves the opponent counterplay.
- Checkable with: needs engine line
- Examples: KwU9YZOZkQU#67, Z5QLUtjiGFg#17, js6ZLkfXwEg#24

## Prophylactic square denial — 15
- Detect: Get the opponent's desired move D from a null-move engine line, for example a knight jump, a rook entry, or a defender reaching a guard square. After our candidate move, D's target square is attacked by our pawn or piece, or the line D needs is blocked. D is then illegal, loses material, or drops out of the opponent's good moves. A further signal: the enemy piece's safe legal moves fall.
- Proves: The opponent's best route or defence is cut off before we carry out our own plan. The contrast move allows D, and the engine shows D improving the opponent's position.
- Checkable with: needs engine line
- Examples: 7Tueff34xjA#58, WSEAjQgHpYs#83, lyUZn39V6TY#28

## Prophylactic pawn move killing the opponent's lever or break — 14
- Detect: Before our move, the opponent has a pawn push X (such as ...b5, g4 or d5) that passes SEE on its destination square, meaning it does not lose material. After our pawn or piece move, X is illegal because its square is occupied or blocked, or X fails SEE. A further signal: the opponent's break square is now controlled by more of our pieces than theirs.
- Proves: The opponent loses their only active plan on that wing. The contrast move lets the break come with tempo.
- Checkable with: chess.js only
- Examples: 11hlPJYNX_s#60, SV-y9Ai7QkA#6, KAH-POAsnyE#22

## Knight on a pawn-proof outpost — 14
- Detect: Square T is an outpost when no enemy pawn on an adjacent file stands behind T's rank, so no pawn can ever attack it. T should be defended by our pawn or piece. A special case is the square directly in front of an isolated pawn. The plan lands a knight on T, possibly after first trading off the enemy minor piece that guards T. From T the knight should attack targets or key squares.
- Proves: The knight gets a permanent post it cannot be chased from. A square a pawn can hit just gets the knight kicked with loss of tempo.
- Checkable with: chess.js only
- Examples: HvrXmUORIcQ#12, PHAmfkkrSSs#23, XvyJvuj8NdM#19

## Flank pawn lever to open a file or kick a piece — 12
- Detect: An a-, b- or h-pawn push (for example a5, b4, b5 or h5) does one of two things. It attacks an enemy minor piece. Or it makes contact with an enemy pawn so that an exchange leaves a file half-open or open. One of our rooks or our queen is on that file or can reach it in one move, and the file leads to the enemy king or a weak pawn.
- Proves: The push gains tempo or a line for the heavy pieces on the wing where we are stronger. A piece move keeps the files closed.
- Checkable with: chess.js only
- Examples: 2Mys0GRUgM4#26, Es8YFQCP2TM#16, HywK8lbZ2wQ#3

## Trade off the key defender or active piece — 12
- Detect: The move captures, or offers a trade of, an enemy piece that matches one of these: a fianchetto bishop; the bishop guarding the squares of one colour near the king or near target pawns; the main defender of a square next to the king; or the enemy's most mobile piece. Detect it when our moved piece attacks that piece, or lines up with it, and the piece's value is equal to or greater than ours. After the trade, our attackers on the squares it used to cover should outnumber the defenders.
- Proves: With the defender gone, the king's squares or the weak pawns are exposed. Keeping the piece on lets it keep holding.
- Checkable with: chess.js only
- Examples: 0ipLPOAN_m8#33, LvWVEAyZzxc#11, Jt5bST3j-Cw#19

## Rook invasion: double on a file, reach the 7th rank — 11
- Detect: Two of our heavy pieces stand on an open or half-open file with no pawn of ours on it. Or a rook reaches the enemy 2nd rank (our 7th) and attacks pawns or the king. This includes first using a pawn push to drive away the piece guarding the entry square. In the endgame, the king may march toward the enemy pawns instead.
- Proves: Control of the file turns into invasion: pawns are won or the defence is paralysed. If the rook enters while the guard is still present, the rook is traded off.
- Checkable with: chess.js only
- Examples: r7W4yl6y29c#116, W8YPj9QMtEs#72, 6nEI2p3ftgk#33

## Lever against the base of a locked pawn chain — 9
- Detect: Find each locked pawn chain (diagonal pawn links blocked head-on by enemy pawns) and the chain's rearmost pawn, its base. The candidate pawn push, or the push after it, attacks that base. Hitting the head of the chain does not count.
- Proves: The break hits the chain where it is weakest. Shuffling pieces, or striking the head, leaves the chain intact.
- Checkable with: chess.js only
- Examples: PSQS88VdZU#18, FRuDd_oXz4#84, 4Y88u0Qjd5s#12

## Rook lift / heavy-piece battery toward the king — 9
- Detect: A rook moves along its 3rd or 4th rank, or a queen or rook moves, so that it reaches a file or diagonal on or next to the enemy king. Its path must avoid squares attacked by enemy pawns. Afterward, two or more of our heavy pieces share that line, and attacks on the king zone increase.
- Proves: When the line opens, the pieces arrive at once. A rook left on its back rank adds no attackers.
- Checkable with: chess.js only
- Examples: Gti01VN0zXA#31, WwRujiYpgq0#11, MvaAX4pTvYU#7

## Move order / pre-placement that keeps the follow-up working — 8
- Detect: There are two orderings of the same plan, or a quiet move followed by key follow-up F. Test F against every reasonable enemy reply in the engine lines. The correct order keeps F strong after all replies. In the wrong order, some reply blocks the key square or kicks the piece, and the target setup can no longer be reached.
- Proves: Only the right order keeps the plan achievable. Rushing lets the opponent pick a refutation.
- Checkable with: needs engine line
- Examples: 6WyNj23mrCc#16, FozbGMUOOjs#42, EPS51oKRgpU#54

## Pawn push that restricts or traps an enemy piece — 6
- Detect: Count an enemy piece's safe squares: squares it can move to that are neither attacked by a lower-value piece nor under-defended. The pawn push qualifies if this count falls to 0 or 1, or if the piece is attacked and has to retreat. A trap is real only when the count reaches 0.
- Proves: The piece is expelled with tempo, made passive, or won. If an escape square remains, the trap plan fails.
- Checkable with: chess.js only
- Examples: Y5bZoD6TM0#57, 4T9-0D4SnMk#7, _4xbS0Crtic#52

## Play on the wing with an available lever and more pieces — 6
- Detect: Split the board into sectors: files a–c, d–e and f–h. For each sector, check whether one of our pawns can reach, without being blocked, a square that attacks an enemy pawn; that is an available lever. Also count our pieces in the sector. The plan move should be in the sector that has a lever and the most pieces.
- Proves: Progress needs a reachable break plus piece support. Moves on a wing with no lever achieve nothing.
- Checkable with: chess.js only
- Examples: FRuDd_oXz4#9, 4GIsh7cTsHc#31, 2Mys0GRUgM4#5

## Evict an outposted enemy piece with a pawn — 5
- Detect: An enemy knight stands on a square that one of our pawns can attack within 1–2 pushes. If our own piece blocks that pawn, the plan first moves the blocker (as Nc3-e2 clears the way for c3), then pushes the pawn.
- Proves: The dominant piece is kicked away or traded, which regains control. Leaving the blocker in place keeps the knight unassailable.
- Checkable with: chess.js only
- Examples: 9JUlD51s6zE#54, C4xtj2rc0_k#44, oF7Rh6qXj1A#25

## Bad bishop locked behind its own pawns — 4
- Detect: A bishop has 2 or fewer legal moves and stands behind its own fixed pawns on its own square colour. The plan either fixes more pawns on that colour, or keeps the structure closed when the bad bishop is the enemy's.
- Proves: We keep a lasting mobility edge. The contrast move allows a pawn exchange that frees the bishop.
- Checkable with: chess.js only
- Examples: Z4WjtjMl3j8#7, fABTn305-Eg#41, f8alAsVJRc8#83

## Plan too slow (tempo race) — 4
- Detect: Compare N, the number of moves the plan needs in its engine line, with M, the number of enemy moves needed to block or remove the plan's key square or target. If M is N or fewer, the plan is neutralised. A faster plan reaches its goal in fewer moves.
- Proves: A long plan gets stopped before it lands, so the faster alternative is correct.
- Checkable with: needs engine line
- Examples: gOKiOKPv-X0#34, ac2evoOBWko#18, e4sg69QooO0#43

## Secure the landing square before occupying it — 3
- Detect: Goal move M puts a piece on square S, where enemy attackers on S currently outnumber our defenders. A preparatory move P raises our defenders of S to at least the number of attackers. After P, M is safe; played before P, M fails SEE on S.
- Proves: Order matters: playing M at once drops the piece, while after P the plan goes through safely.
- Checkable with: chess.js only
- Examples: Ytkf3qZTj74#19, Ytkf3qZTj74#23, i9lgxqlkUgQ#66

## Induce a permanent pawn weakness — 3
- Detect: Compare the enemy pawn structure at the start and end of the engine line. Count the new isolated pawns, new backward pawns, and new holes (squares no enemy pawn can ever attack again) that appear in the enemy camp after our move.
- Proves: The plan creates a lasting target. The contrast move leaves the opponent's structure healthy.
- Checkable with: needs engine line
- Examples: OTPaZw39P-8#80, Oj04sSCzraE#59, UiNSl_OnvDQ#9

## Endgame passed-pawn plan — 3
- Detect: Material is reduced. The line either creates a passed pawn (no enemy pawns ahead of it on its own or adjacent files) or advances an existing one, with our rook behind it or beside it. Track the passer count and the rank of the most advanced passer.
- Proves: The passer's advance ties down the defenders and wins. Without a passer the position is drawish.
- Checkable with: needs engine line
- Examples: lryqtSMy4pY#36, ndNfx0HHcLk#28, r7W4yl6y29c#94

## Colour-complex holes after a bishop is gone — 2
- Detect: The opponent has no bishop of colour C, while we have a bishop or queen that can use colour C. List the squares of colour C near the enemy king or enemy pawns that no enemy pawn can attack, and check that our pieces can reach them.
- Proves: Those squares become permanent entry points that the opponent cannot contest.
- Checkable with: chess.js only
- Examples: j_KLuENJVaw#3, kO23hnArI4Y#88

## Keep pieces and tension instead of trading — 2
- Detect: The candidate move retreats a minor piece to a safe square. The alternative trades that piece or leaves it en prise. Compare the minor-piece count and the number of unresolved pawn tensions (pairs of pawns attacking each other) after each move.
- Proves: Keeping material and tension preserves winning chances. Trading leads to a dry position or loses material.
- Checkable with: chess.js only
- Examples: 8L-cDJJBbxc#6, 6uFhzy3VnXA#54

## Pawn takes over a piece's guard duty — 2
- Detect: A piece guards or blocks square S against an enemy line. The plan moves that piece away and advances a pawn so the pawn now guards or blocks S, and the enemy line through S stays blocked.
- Proves: A pawn is a cheaper, more stable guard, and the piece is freed for other work.
- Checkable with: chess.js only
- Examples: bXAHcPB2hEk#59, fABTn305-Eg#41

## Build notes
The existing comparison only sees material, mate, king and castling status, and the bishop pair. It is blind to almost all of these plan patterns, because plan moves usually leave material unchanged within the line. Those signals cover only two patterns: 'Simplify when ahead' (material lead kept while non-pawn piece count falls; add the piece count) and the payoff end of 'Pile attackers on a fixed weak pawn' (a pawn won at the end of a long line). The unseen patterns are listed below, each with the simplest detector.

1) Pile attackers on a fixed weak pawn. First classify weak pawns from the pawn files: isolated, backward, or blockaded. Then compare attackers minus defenders before and after the move, using chess.js attackers() plus an x-ray pass that removes our front piece and recounts.

2) Prepare a pawn break; Secure the landing square; Prophylactic pawn move killing the opponent's lever. All three use one SEE function on a square. Run it on the target push or landing square in the position after a null move, once before and once after the candidate move. The flag fires when the result flips from losing to not-losing, or, for prophylaxis, the opponent's push flips from not-losing to losing or illegal.

3) Pawn storm toward the castled king. Our pushed pawn's file is within 2 of the enemy king's file, and the kings are on opposite wings or the centre is locked. Flag a decrease in rank distance to the enemy shield pawns, or a new pawn contact with a shield pawn.

4) Flank pawn lever and Lever against the chain base. Flag new pawn-attacks-pawn contacts created by the move. For the chain lever, the attacked pawn must have no pawn of its own colour diagonally behind it, which marks it as the chain base. For the file lever, also check whether the file becomes half-open (pawn counts per file) with one of our rooks or our queen on that file or within one move of it.

5) Raise attacker count on the enemy king zone; Rook lift / heavy-piece battery. Count our attackers on the king square plus its adjacent squares, and enemy defenders of those squares, at the start and end of the line. For the battery, add a check for two of our heavy pieces aligned on one line.

6) Knight on a pawn-proof outpost; Evict an outposted piece; Colour-complex holes; Induce a permanent pawn weakness. All of these use a pawn-attack-span bitmap: for each square, can any enemy (or our) pawn on an adjacent file ever attack it?
- Outpost: our knight sits on a span-free square, defended.
- Evict: our pawn push reaches the knight's square span.
- Holes: span-free squares of the missing bishop's colour near the king.
- New weakness: diff the holes and isolated/backward pawns between the start and end of the line.

7) Reroute a piece toward a goal square. Use breadth-first search (BFS) over piece moves on the board for the path length to a goal square, where the goal is an outpost or king-zone square. The move should lower the path length.

8) Pawn push that restricts or traps an enemy piece; Bad bishop locked behind its own pawns; Keep pieces and tension. Count per-piece safe mobility: legal moves to squares not attacked by a lower-value piece and not losing SEE. For the bad bishop, also count own fixed pawns on the bishop's colour. For tension, count minor pieces and mutually attacking pawn pairs.

9) Prophylactic square denial. Make a null move, take the opponent's engine top-k moves, and check whether those moves become illegal or SEE-losing after the candidate.

10) Rook invasion. Check for a rook on the enemy 2nd rank, or two of our heavy pieces on a file with no pawn of ours on it.

11) Trade off the key defender or active piece. Mark the enemy pieces that defend king-zone squares or weak-pawn squares. Fire when the line removes one of them and our attacker surplus on those squares rises.

12) Play on the wing with an available lever. Per sector, check whether any pawn of ours can reach a lever square through empty squares, and count our pieces in the sector.

13) Endgame passed-pawn plan. Count passed pawns and the rank of the most advanced one at the start and end of the line.

14) Move order / pre-placement; Plan too slow; Simplify when ahead. These need multiple engine lines, compared by eval and by whether the key square is still reachable at the end. The simplify case is mostly covered already; just add the piece count.