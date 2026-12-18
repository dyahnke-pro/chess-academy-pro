# Cause computer spec — weak-square
897 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Pawn move creates a permanent hole — 93
- Detect: Compare the position before and after a pawn move by side X, or after replaying a forcing sequence that ends in a pawn concession. For each square S on ranks 3-6 from X's side on the files next to the moved pawn: before the move, at least one X pawn on file S-1 or S+1 stood on a rank behind S and could still advance to a square attacking S. After the move, no such X pawn remains, because those pawns are gone or have already passed S. Increase the weight when S is central or in the king zone, when an enemy minor piece (especially a knight) can reach S in 1-3 moves, when an enemy pawn already covers S, or when two holes appear at once (e.g. e6+g6 leaving d6/f6).
- Proves: The move permanently gives up pawn control of S, so an enemy piece can settle there without ever being chased by a pawn. A contrast move that keeps the guarding pawn back (a6 instead of a5, d5 instead of e5, a neutral developing move) produces no new hole.
- Checkable with: chess.js only
- Examples: FRuDd_oXz4#20, CfCoA7jQu84#38, LvWVEAyZzxc#18

## Piece on a pawn-proof outpost — 82
- Detect: A knight (sometimes a bishop or rook) of side X stands on square S, ranks 4-6 from X's side. Conditions: (a) no enemy pawn on file S-1 or S+1 stands on a rank from which it could advance to attack S; (b) S is defended by an X pawn; (c) optionally, the enemy has no knight within 2 moves of S and no bishop of S's colour. Bonus when S is the stop square of an enemy backward or isolated pawn, or when the piece attacks enemy pieces, pawns or king-zone squares. A variant checks whether an X knight can reach such an S within 1-2 moves.
- Proves: The piece cannot be evicted by pawns, only traded for a piece, so it dominates long-term. That justifies spending tempi or declining material to get it there. The contrast line puts the piece on a square a pawn can kick, or lets a pawn occupy S instead of a piece.
- Checkable with: chess.js only
- Examples: 33EpuPv4ULw#16, CpaJYTaDHM0#32, bXAHcPB2hEk#30

## Colour-complex weakness — 56
- Detect: Side D has no bishop of colour C, or has just traded, lost or blocked it. Several squares of colour C in D's king zone (king square, adjacent squares, two ranks in front) or in the centre cannot be attacked by any D pawn, typically after g6/e6, f6, h6, b3 or a fianchetto without its bishop. Count those squares. Fire when there are 2 or more of them and the opponent has a bishop of colour C, a queen, or a knight that attacks them or can reach them in 1-2 moves.
- Proves: Nothing of D's can ever contest that colour, so enemy pieces invade it with mating threats or a lasting bind. This justifies pawn sacrifices and keeping the bishop, and it condemns trades or material grabs that remove the last defender of that colour.
- Checkable with: chess.js only
- Examples: 0WPNVHZmYE8#16, 5EzQZ6y0shc#7, DnJl1cmihNQ#49

## Winning the attacker/defender count on a key square — 50
- Detect: For a key square S (a hole, an outpost, a pawn-break square, or the stop square of an isolated queen's pawn), count each side's attackers before and after the candidate move. Include x-ray batteries and exclude pinned pieces. The move counts when it does one of three things: raises own control of S to at least the enemy's, covers a square that an enemy piece or pawn needs to land on safely, or blocks access to S. Examples: Re3 on e5, Be6 on d5, a6 against Nb5, f3 against Ng4.
- Proves: A weak square matters only to the side that wins the fight for it. The move secures occupation or denial of S. The contrast move leaves the count unchanged, and the engine line then shows the enemy landing on S or executing the break.
- Checkable with: chess.js only
- Examples: 0npOMfkAlVU#3, IHjt6amFgyE#41, bRMHNmDMLqw#3

## Removing (or keeping) the guardian of the key square — 34
- Detect: List the minor pieces that attack hole S, together with the bishop of S's colour. A capture or trade by side X removes or deflects one of those guards, for example Bg5xf6 against a knight covering d5, or Bxc3 or Bxf3. Afterwards the enemy's guard count on S drops to 0, or below X's attacker count, and the engine line shows an X piece landing on S and staying. The mirror case is a move that trades away X's own last guard of its hole, which is bad.
- Proves: The exchange is about the square, not about material. Once the guard is gone, the hole can be occupied (good knight vs bad bishop). The contrast line, such as a material grab like Bxa2, leaves the guard alive or gives up one's own guard.
- Checkable with: needs engine line
- Examples: 38QzSkFRn4E#30, 7Tueff34xjA#2, Gk7MNomOOSA#1

## Prophylactic denial of an entry square — 16
- Detect: Before the move, an enemy knight or bishop can legally reach square E in 1-2 moves. From E it would attack material, hit the king zone, or be unkickable. After the candidate move, E is attacked by an own pawn, or by own pieces at least as often as the enemy supports E, so landing there loses material. Examples: h3 against g4, a6 against b5, Bf6 covering d5. When a pawn does the denying, also check that the pawn move creates no new hole.
- Proves: The move shuts the enemy piece out before it arrives. In the contrast line the piece lands on E and wins material (e.g. Nd5 followed by Nxb2) or entrenches itself.
- Checkable with: chess.js only
- Examples: 6nEI2p3ftgk#60, 5MAKlJpkpsg#36, S-ZY3NtFO20#6

## Hole matters only if it is reachable — 12
- Detect: For a hole S, run a BFS over the opponent's knight moves and bishop lines on the current board, using only squares not attacked by own pawns, and find the minimum number of moves to reach S. Also check that the matching-colour bishop or queen exists. If no enemy piece can reach S within N moves (about 3), or if own control of S already exceeds the enemy's, the hole is harmless or immediate occupation is unnecessary.
- Proves: It justifies conceding a hole, such as f4 leaving e4, or delaying occupation of a controlled hole, because no enemy piece can use it in time. This filter stops every hole from being flagged as a mistake.
- Checkable with: chess.js only
- Examples: PACqm__Sne8#73, hBzXn8Kdaao#31, Qkv7D-BGAt4#13

## Pawn clamp on a key square — 9
- Detect: An X pawn attacks square S in the centre or the enemy half, and no enemy pawn can ever challenge that pawn or contest S. The test is the hole test applied from the enemy's side, plus the clamping pawn being unattackable by enemy pawns. Use it to compare recaptures: prefer the one that keeps the clamping pawn (dxc6 vs bxc6). Also use it for moves that make the enemy's planned break or outpost square pawn-controlled, such as ...e5 stopping d4.
- Proves: Control of S is permanent, so enemy breaks through S and pieces on S are ruled out and the enemy structure is frozen. The contrast recapture or move gives up the clamp.
- Checkable with: chess.js only
- Examples: 1AMYr01rkHE#26, Y5bZoD6TM0#3, 358seoKegqA#13

## Knight route to a hole — 7
- Detect: Find a hole or outpost S. Run a BFS of knight moves from each own knight to S over squares not attacked by enemy pawns. The candidate move is the first step of a shortest route (e.g. d7-f8-e6-d4), and the engine PV actually reaches S. Mark the route as delayed if an enemy minor piece currently covers S or a square on the route.
- Proves: A quiet regrouping move is justified because it is the fastest way to bring a piece onto the weak square. Natural alternatives, such as a developing square or a knight trade, do not shorten the distance to S.
- Checkable with: needs engine line
- Examples: PACqm__Sne8#24, RzfG5SfKRak#32, QJ3YfBMrVls#1

## Stopping the pawn that would cover or kick — 7
- Detect: An enemy pawn P could advance to attack own piece or outpost square S (e.g. b4 against Nc5, c4 against Bb5), or could advance to repair its own side's new hole. After the candidate move, P's advance square is blocked, attacked more times than it is defended (so the push loses material), or P is fixed by an opposing pawn (e.g. ...a5 against b4, ...a6 against a4-a5). Check that the push is illegal or loses material after the candidate, and is safe after the contrast move.
- Proves: The move keeps the outpost or hole permanent. Without it, the pawn kick evicts the piece, or the opponent repairs the hole with further pawn moves.
- Checkable with: chess.js only
- Examples: PSQS88VdZU#2, Y5bZoD6TM0#34, Ty0DEz4Wevw#29

## Pawn clearance then piece occupation — 6
- Detect: The engine line has three steps. First, an own pawn leaves or passes square S, or forces an enemy pawn off it (e.g. e5, d5). Second, S then passes the enemy-pawn-proof test. Third, an own piece lands on S within a few plies. If a pawn on S is given up, own attackers on S must be at least the enemy's, so an enemy pawn cannot refill S.
- Proves: The pawn move's purpose is to create a piece square. Without the clearance, S stays blocked or pawn-covered. Without the control, the opponent refills S with a pawn.
- Checkable with: needs engine line
- Examples: Am8glebGwQ#36, Y5bZoD6TM0#65, 1PI3xfMiUE4#48

## False outpost — 5
- Detect: A piece stands on square T, supported by an own pawn, but the outpost fails one of two tests. Either an enemy pawn on file T-1 or T+1 can reach an attacking square in 1-2 legal moves (e.g. ...a6 or ...f6), or an enemy minor piece can capture on T and the static exchange on T is unfavourable for the occupier.
- Proves: The tempting occupation is not permanent, because a pawn break or a trade removes the piece. The contrast plan occupies a truly pawn-proof square instead.
- Checkable with: needs engine line
- Examples: S-ZY3NtFO20#11, SV-y9Ai7QkA#19, UN41NRg5Ul4#25

## Pawn lever carves out a square — 4
- Detect: An own pawn push attacks an enemy pawn or piece that guards or occupies square S (e.g. f5 hitting a knight that guards d5). After the forced reply in the engine line, enemy guards of S decrease, or S becomes a hole by the hole test, while own control of S remains.
- Proves: The push forcibly creates the weak square instead of waiting for it to be conceded. Slower moves let the defender consolidate S.
- Checkable with: needs engine line
- Examples: Ov4J-FZWoQg#92, SDIQje8v5SY#41, Qkv7D-BGAt4#29

## Blockade of the stop square — 2
- Detect: An enemy pawn is isolated (no friendly pawns on adjacent files) or passed. Own pieces attack the square directly in front of it at least as many times as the enemy supports it, and ideally an own minor piece occupies it.
- Proves: Holding the stop square prevents the pawn's advance or break and gives a safe blockading post. The contrast move lets the pawn advance.
- Checkable with: chess.js only
- Examples: ac2evoOBWko#52, W8YPj9QMtEs#128

## Build notes
Material, mate, castling and bishop-pair comparisons see none of these patterns directly. All of them are structural or square-control facts that cost no material and often show only a small eval gap. Bishop-pair only notes that a bishop is missing, not which colour squares are now unguarded. Build three shared helpers first. (1) pawnCanEverAttack(S, side): true if a pawn of that side on file S-1 or S+1 stands on a rank behind S. For White this means pawn rank < S rank - 1 or = S rank - 1, i.e. it can reach S rank - 1; mirror the rule for Black. Optionally ignore pawns blocked by a pawn on the same file. Then isHole(S, side) = !pawnCanEverAttack(S, side). (2) attackers(S, color) using chess.js v1 board.attackers(), plus a simple x-ray pass that re-scans after removing the front slider, with pinned pieces excluded. (3) bfsDistance(piece, S, avoid = enemy-pawn-attacked squares) for knights, with bishops via line reach. Detectors: Pawn move creates hole: diff the isHole sets before and after each pawn move, or at the end of the PV for sequences; keep ranks 3-6 and fire if an enemy minor piece has bfsDistance ≤ 3. Outpost: piece on S with isHole(S, enemy), S defended by an own pawn, and no enemy knight within 2 moves or enemy bishop of S's colour; the contrast line shows the piece on a non-hole square. Colour complex: for colour C, count king-zone and central squares of C that are holes for D, gated on D having no bishop of C and the opponent having a C bishop, queen or knight within 2 moves; fire at 2 or more. Control count / entry denial / blockade / stop-the-kick: compare attackers(S, us) - attackers(S, them) before and after the candidate, and test whether the enemy landing move or pawn push on S becomes illegal or loses material (one-ply SEE). Guardian removal: after a capture in the PV, check that enemy attackers on hole S fell to 0 or below ours and that an own piece reaches S later in the PV. Reachability filter: suppress hole flags when min enemy bfsDistance > 3, or when our control already exceeds theirs. Clamp: own pawn attacks S and isHole(pawnSquare, enemy) holds; for recaptures, compare clamp counts between the alternatives. Knight route: the candidate's to-square lies on a shortest knight BFS path to a hole and the PV arrives there. Clearance and lever: scan the PV for a pawn move after which S flips to a hole or enemy guards drop, followed by own occupation of S within 4 plies. False outpost: run the outpost test with a 1-2-move pawn-advance lookahead and an SEE on T.