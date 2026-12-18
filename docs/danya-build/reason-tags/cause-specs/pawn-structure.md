# Cause computer spec — pawn-structure
1250 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Lever against a pawn chain base or supported central pawn — 47
- Detect: After the move, one of our pawns diagonally attacks an enemy pawn (pawn-to-pawn contact). Classify the target: it is the BASE if it defends another enemy pawn and is not itself defended by a pawn; it is the TIP if it is the frontmost pawn of the chain. Also count the target's pawn defenders. After the exchange in the line, check: (1) whether the remaining chain pawn drops to 0 pawn defenders; (2) whether a file is opened or half-opened for our rook; (3) whether our breaking pawn's destination has attackers > defenders, which makes the lever premature.
- Proves: Striking the base dissolves the chain's support, opens lines and creates targets. A quiet move or a lever against the tip leaves the chain intact. An unsupported lever just loses the pawn.
- Checkable with: needs engine line
- Examples: 2jXSWOTKx8M#26, 8L-cDJJBbxc#34, ILYWTV0uCio#37

## Move creates a backward or isolated weak pawn — 32
- Detect: After the move, a friendly pawn P has no friendly pawn on an adjacent file that is level with or behind it, so P can never be pawn-defended. Weight P higher when: (a) its stop square is attacked by an enemy pawn; (b) its file is half-open for the opponent; (c) an enemy knight can reach a square no enemy pawn can ever attack from which it hits P. Compare the count of such pawns with the alternative move.
- Proves: The move leaves a permanent target that only pieces can defend, often with a hole in front of it. The alternative keeps the pawn supportable.
- Checkable with: chess.js only
- Examples: 2Mys0GRUgM4#9, NqtT3roFaBs#21, VBxmm4zzC1g#15

## Pawn defended by a pawn (chain building / base reinforcement) — 29
- Detect: For a key own pawn (often central), compare the number of pawn defenders (a friendly pawn diagonally behind it) before and after the move, together with the count of enemy attackers on it. Flag moves such as c3/e3 behind d4 or c6 behind d5. Contrast with defending the pawn by a piece only.
- Proves: A pawn guarded by a pawn cannot be won by piece pressure, only by a lever. This frees pieces from defence. The contrast leaves it dependent on deflectable pieces.
- Checkable with: chess.js only
- Examples: Gti01VN0zXA#8, 898k4qkY0vg#56, aEKSPFwvFoY#21

## Passed pawn creation, advance or stopping — 26
- Detect: Detect passed pawns: no enemy pawns ahead on the same or adjacent files. Record their rank and distance to promotion, whether they are connected or outside, whether the enemy king is in the pawn's square, and whether a blockader sits on the path or a piece controls the queening square. Flag a move or exchange that creates a new passer, and a pawn roller that forces enemy pieces to retreat.
- Proves: A manufactured or advanced passer ties down or outweighs enemy material. The contrast move either fails to stop the passer in time or hands one to the opponent.
- Checkable with: needs engine line
- Examples: 1tbpB-Qrqds#35, js6ZLkfXwEg#12, NkfhN1_sC4E#27

## Fixing, freezing or clamping enemy pawns and pieces — 26
- Detect: After the move, count enemy pawns that have zero safe advances, because their stop square is occupied, or is attacked by at least as many of our units as they have supporters. Also check: (1) enemy knight and bishop mobility before and after the move; (2) for a bad bishop, own pawns on the bishop's colour, and the bishop's legal-move count before and after.
- Proves: Fixed pawns become permanent targets and enemy pieces lose squares. Letting the pawn advance would free it.
- Checkable with: chess.js only
- Examples: Am8glebGwQ#4, C14ui8o_esM#39, IHjt6amFgyE#18

## Trade that wrecks the enemy pawn structure — 25
- Detect: A capture on a square where the opponent's only good recapture is by a pawn (Bxf6 gxf6, Nxc6 bxc6, Bxf3 gxf3). Compare the opponent's doubled pawns, isolated pawns, island count, and pawns missing from the king shield before and after. Add weight when queens are off.
- Proves: Permanent defects or king exposure justify giving up the bishop pair or a tempo. The enemy move that allowed the trade is the cause.
- Checkable with: chess.js only
- Examples: -FRuDd_oXz4#5, YFoByIzKGUk#10, kQHOIgVhyow#26

## Choosing the recapture that keeps one's own structure — 21
- Detect: For each legal recapture on the square, compute the following metrics on the resulting board and flag the worse option: islands, doubled pawns, isolated pawns, backward pawns, pawn-chain length, king-shield pawns, and new half-open files for us.
- Proves: The chosen recapture avoids an isolani, doubling or loss of shelter, or doubles only to gain an open file or key-square control. The rejected one creates targets.
- Checkable with: chess.js only
- Examples: -PSQS88VdZU#7, Gk7MNomOOSA#15, O0JmBfMtiWs#59

## Piling up on a fixed weak pawn — 21
- Detect: An enemy pawn has no possible pawn defender and cannot safely advance. Count our attackers against its defenders now, and count those that can be added within 1–2 moves. Flag a move that raises the attacker count (rook lift, knight route, queen hitting b2/b7) or a move that removes the pawn's sole piece guard.
- Proves: If attackers can outnumber defenders, the pawn falls or enemy pieces are tied down. If the defence keeps pace, the attack is empty. A contrast move that closes the line or trades the attacker removes the pressure.
- Checkable with: needs engine line
- Examples: CZC9BI_joNU#37, R2skmBe07aQ#31, NkfhN1_sC4E#36

## Prophylactic or restraining move stops an enemy pawn break — 20
- Detect: List the enemy's safe pawn pushes before and after the move. A push is safe if its destination is not attacked by more of our units than it has defenders. Flag thematic break or expansion squares (b5, c5, d5, f5, f4, d4) that go from safe to unsafe.
- Proves: The move removes the opponent's freeing or space-gaining lever. The contrast move allows it and the counterplay that follows.
- Checkable with: needs engine line
- Examples: EN72rn5tVYI#7, W8YPj9QMtEs#109, OMpuTbOzyoc#24

## Isolated queen pawn: target, blockade and trades — 19
- Detect: A pawn with no friendly pawns on the adjacent files (often the d-file). Check: (1) its stop square, and whether an enemy piece occupies it that no enemy pawn can ever attack; (2) the control count of the stop square for each side; (3) the attackers versus defenders on the pawn; (4) the non-pawn material count across the line.
- Proves: A blockaded isolani with pieces traded off is a liability. One whose owner controls the stop square and keeps pieces on is dynamic. Creating one, or trading into an endgame against one, is wrong.
- Checkable with: chess.js only
- Examples: W8YPj9QMtEs#51, KV90PAgPO2A#1, B7r1bgPEyIQ#20

## Pawn move or exchange creates permanent holes — 18
- Detect: Compare the position before and after the pawn move or capture. Find squares that one of the mover's pawns could attack before but no mover pawn can ever attack afterwards, because the adjacent-file pawns have passed that rank or are gone. Also list units that the moved pawn used to defend and that are now undefended. Flag cases where an enemy piece can reach a hole within 1–2 moves.
- Proves: The move permanently gives up squares as enemy outposts or loosens units. The quieter contrast move keeps the squares pawn-controlled.
- Checkable with: chess.js only
- Examples: 4Y88u0Qjd5s#7, Ytkf3qZTj74#7, kYbh2NTFsS8#24

## King-shield weakening, hooks and pawn storms — 14
- Detect: Look at the shield pawns within 1 file of the castled king. Detect shield pawns that have advanced or been broken, and dark- or light-square holes next to the king with no pawn cover. Detect an advanced enemy shield pawn that our pawn can contact to open a g- or h-file (a hook). Count files opening toward the king, with a rook or queen on them, along the engine line.
- Proves: Advanced or broken shield pawns give the attacker levers, holes and open files. An unweakened shell resists the same attack. A storm without piece backing fails.
- Checkable with: needs engine line
- Examples: 1zfJ7ABoh8k#7, 8wVtlbPj9bo#5, Gti01VN0zXA#29

## Load-bearing central pawn holding key squares — 12
- Detect: A central pawn (c through f files) controls squares the enemy wants, such as outposts or break squares. Check whether it is defended by pieces only, and whether a move removes, pins or deflects a defender so that attackers exceed defenders. Use the line to check whether its loss yields the controlled squares to enemy pieces.
- Proves: Keeping the pawn, or adding pawn support, holds the centre. Allowing its loss or a premature advance hands over squares and collapses the centre.
- Checkable with: needs engine line
- Examples: 4_Ev1a1_2Mg#28, SziecWG-v0c#19, 1rcEbI44WqE#5

## Break readiness by exchange count on the break square — 9
- Detect: For a candidate break square S, run a static exchange evaluation over all attackers and defenders of S. Also check for pins on our supporting pieces, pawns left undefended behind the push, and own bishops that the push would block (bishop mobility before and after).
- Proves: A break works only when we keep control of S after the exchanges. Otherwise prepare it first (develop, unpin) or choose the other break.
- Checkable with: needs engine line
- Examples: FozbGMUOOjs#64, Nu5BrqlnACs#39, MvaAX4pTvYU#5

## Dissolving a weakness (own or allowed to the opponent) — 8
- Detect: A backward or isolated pawn exists. After the candidate move and the best reply, check whether that pawn can safely advance or be exchanged, meaning its advance square has attackers ≤ defenders or a pawn capture exists. Compare the weak-pawn count and the number of tied defenders before and after.
- Proves: Liquidating one's own weak pawn removes a target. Attacking an enemy weakness with a pawn may let the opponent dissolve it; keeping it fixed and using pieces is better.
- Checkable with: needs engine line
- Examples: 1AMYr01rkHE#34, ADPy7sCbiUU#12, RzfG5SfKRak#61

## Ugly but self-defending structure — 8
- Detect: Doubled pawns or extra islands exist, yet most pawns are pawn-defended (or can be in one move), no pawn has attackers > defenders, and the doubled pawns control central squares or give a half-open file. The engine eval does not drop compared with the cosmetic alternative.
- Proves: Structure quality is about defensibility, not appearance or pawn count. Avoiding the structure out of fear is unjustified, while a big centre with an over-attacked pawn is the real liability.
- Checkable with: needs engine line
- Examples: 38QzSkFRn4E#15, Z5QLUtjiGFg#40, iXZDALKuDEc#27

## Closed or weakness-free structure — 7
- Detect: For each side, count weak pawns (isolated, backward, doubled-and-attacked, or fixed without a pawn defender) and holes. Check whether the central files have interlocked pawns. Compare the push against the exchange in central tension: count the open and half-open central files after each, and check whether an enemy pawn gains a free advance that opens a bishop diagonal.
- Proves: Keeping the centre closed or the shell intact gives the opponent nothing to attack and keeps enemy bishops blocked. The contrast opens lines for the better-placed side.
- Checkable with: needs engine line
- Examples: HAMhInc37gI#4, 8wVtlbPj9bo#24, JKxlT73xpYo#13

## Overextended pawn centre — 6
- Detect: Two or more of the mover's pawns sit on relative rank 4 or 5 with fewer pawn defenders than the enemy pawn levers available, while minor pieces are still on the back rank. In the line, an enemy break wins or wrecks a centre pawn.
- Proves: Advanced pawns without support become lever targets. A modest setup, or development first, avoids the collapse.
- Checkable with: needs engine line
- Examples: CZC9BI_joNU#15, k4T6TJGOSA0#4, CXvo1dMF1Qs#14

## Pawn-anchored outpost piece — 5
- Detect: A piece stands on a square that is defended by a friendly pawn and that no enemy pawn can ever attack (no enemy pawn on the adjacent files that can still reach a rank to hit it). Flag a move that adds the pawn support or creates such a square.
- Proves: The cheapest unit holds the piece, so it cannot be chased by pawns. This can justify structural concessions such as doubled pawns.
- Checkable with: chess.js only
- Examples: 3UqPa5eV2e0#17, Z4WjtjMl3j8#34, e4sg69QooO0#35

## Overloaded pawn defender — 1
- Detect: One pawn is the sole pawn defender of two or more friendly units. A lever or capture hits it or one of its charges, and in the line the release of tension wins material.
- Proves: The pawn cannot cover both duties, so resolving the tension gains material. Ignoring the tension lets the opponent consolidate.
- Checkable with: needs engine line
- Examples: 5EzQZ6y0shc#51

## Build notes
A material/mate/king-castling/bishop-pair diff of two engine lines sees pawn structure only when it finally turns into lost material or mate, usually beyond the line's horizon. It sees none of the static causes below. Simplest detectors (all run on the end-of-line FEN of both lines, then diffed):

1. Structure metrics vector per side: pawns grouped by file give doubled count, isolated count (no own pawn on file±1), islands (runs of occupied files), and pawn-defended pawns (own pawn diagonally behind). This one function covers recapture choice, wrecking trades, the IQP, and ugly-but-sound structures. Diff the two lines; for king shelter, count own pawns on the king's file±1 within 2 ranks of it.

2. Backward pawn: no own pawn on an adjacent file at the same or a lower relative rank, and its stop square is attacked by an enemy pawn. Add a half-open flag: no enemy pawn on that file.

3. Passed pawn: no enemy pawn ahead on the same or adjacent files. Also record the rank, the 'rule of the square' test against the enemy king, and a blockader on the next square.

4. Holes: a square is a hole if no own pawn on file±1 is behind its rank (relative). Diff the set before and after the move; flag a hole if an enemy knight or bishop can reach it within 2 moves (BFS over chess.js moves with the side to move swapped).

5. Outpost: our piece on a square that is defended by an own pawn and is not a 'future-attackable' square for enemy pawns (same test as holes, from the enemy side).

6. Lever / base: generate pawn moves that create diagonal pawn contact. Mark the target as base if it defends a pawn and has 0 pawn defenders. Then use the engine line to verify that the chain pawn's pawn-defender count reaches 0 or a file opens (a file with no pawns of the mover).

7. Fixed pawn / clamp / prophylaxis: for each pawn, legal advance plus SEE ≥ 0 on the destination gives 'safe advance'. Diff the enemy's safe-advance set before and after the move; a removed thematic break means restraint, and 0 safe advances means fixed. Use chess.js mobility counts of enemy minors for the clamp, and own-bishop mobility for the bad-bishop case.

8. Weak-pawn pressure: attackers minus defenders on the weak pawn (chess.js attackers() for both colours), plus the attackers reachable in 1–2 moves. Diff across lines.

9. Break readiness: static exchange evaluation on the break square, including pinned-defender exclusion via legal-move checks.

10. Centre load / overextension: for central pawns, count pawn defenders versus available enemy levers, and piece defenders versus attackers. Flag pawns that are piece-defended only with attackers ≥ defenders.

11. Hook / storm: an enemy shield pawn advanced off its home rank that our pawn can contact within 1–2 pushes, plus the count of files opened toward the king.

The existing comparer already partly covers wrecking trades and IQP trades through the bishop-pair and material diffs, but it needs metric 1 to name the structural reason.