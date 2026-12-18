# Cause computer spec — piece-activity
2040 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Bishop scope opened or shut by own pawns/pieces — 41
- Detect: For each own bishop (and the queen's diagonals), cast the four diagonal rays and count squares reached before the first blocker. Record whether the blocker is an own pawn, an own piece, or a fixed enemy pawn on the bishop's colour. Also count own pawns on the bishop's square colour. Flag the bishop as bad when its mobility is 3 or less and 2 or more own pawns stand on its colour. Compute the bishop's pseudo-legal moves and its enemy-half squares before and after the candidate move and after the contrast move. Classify the move as opening (removes, exchanges, or advances the blocker) or closing (puts a pawn or piece on the ray, or fixes a chain on the bishop's colour). The same test, applied to the enemy bishop, detects blunting it.
- Proves: The chosen move keeps or raises the bishop's reach in countable squares. The contrast move walls the bishop in behind its own pawns or pieces. A bishop blocked only by a pawn that is about to move can still be rated as having future scope.
- Checkable with: chess.js only
- Examples: 4Y88u0Qjd5s#1, 8EZYSq6c_hg#44, XvyJvuj8NdM#29

## Restricting enemy piece squares / stranded piece — 40
- Detect: For each enemy piece, count its safe destinations. A safe destination is not occupied by its own side and not attacked by a lower-value unit, or is attacked but defended. List the enemy's key landing squares: knight jumps to outposts or forks, checking squares, and open-file entry squares. Compute the drop in safe mobility and the key squares newly attacked or occupied after the candidate move. Flag a piece with 0-1 safe squares as stranded. Flag a piece more than 4 ranks from home with no defender. Compare the summed safe mobility of the two sides.
- Proves: The move works by taking squares away from an enemy piece, which stops a knight jump, a check, or rook entry, or leaves the piece trapped. It can also avoid stranding one's own piece. The contrast move lets the enemy piece land or keeps it free.
- Checkable with: chess.js only
- Examples: 6uFhzy3VnXA#34, Nd2NeAbF3k8#26, R2skmBe07aQ#24

## Trade decided by activity (keep good piece, remove bad/strong enemy one) — 37
- Detect: For each capture or exchange option, score the pieces leaving the board on both sides. The score combines mobility, enemy-half and king-zone attacks, outpost status, and good/bad bishop status (own pawns fixed on its colour). Also note which colour complex near the own king loses its only defender. Flag these cases: we give up our top-scoring piece; the enemy has a reply that forces a trade onto it; or our exchange lets an enemy low-mobility piece recapture and improve. Then check whether the candidate move prevents the forcing trade, for example by covering the landing square.
- Proves: Which piece remains active decides the trade. The good move keeps the strong bishop or attacker, or removes the opponent's only active piece. The contrast hands over the strong piece, frees the opponent's bad piece, or uncovers a colour complex.
- Checkable with: needs engine line
- Examples: Am8glebGwQ#34, CXvo1dMF1Qs#59, Qkv7D-BGAt4#11

## Piece placed where it is kicked with tempo — 35
- Detect: After the piece lands on square S, generate the opponent's legal replies. Count the replies that attack S with a lower-value unit (a pawn push from an empty path, or a minor piece) and that also develop or gain space. Also check whether S sits on an enemy rook or queen line. Call S safe when the count is 0. In the engine line, verify that the piece must move again and ends up on a worse square, measured by mobility.
- Proves: The active-looking square is illusory, because the opponent gains time while chasing the piece. The chosen square keeps the piece working with no tempo loss.
- Checkable with: needs engine line
- Examples: 24yObE8SLzY#3, IEnsliJAt3U#29, TIpUDMzQVmU#12

## Pressure on a weak or fixed target (incl. pins) — 31
- Detect: Mark enemy targets as weak when any of these holds: attackers are at least as many as defenders; the pawn is isolated, backward, or at the base of a chain; it is blocked or cannot be pawn-defended; or it is the king-side pawn f7/h7/f2/h2. Count our attackers on the target, including x-rays through one unit, before and after the move. Detect pins, where the target has a higher-value piece behind it on the same ray. Flag a move that adds an attacker or a pin. Flag a contrast move that leaves the target line or hits only a piece that can step away.
- Proves: The moved piece adds lasting pressure on a weakness, which ties down defenders or wins the target. The alternative square adds no pressure, or makes a one-move threat that is easily dodged.
- Checkable with: chess.js only
- Examples: OTPaZw39P-8#41, 8L-cDJJBbxc#28, l6IwRWbovRU#38

## Rerouting the worst piece to an outpost — 30
- Detect: Find the own piece with the lowest mobility and no attacks on enemy units, weaknesses, or the king zone. Rim knights (on the a/h-file or the back rank) qualify. Run a BFS over 2-3 piece moves, treating own pieces as blockers, to target squares. Targets are outposts in the enemy half that no enemy pawn can attack, squares near the enemy king, squares hitting a weakness, or squares supporting a pawn break. Flag the candidate move when it is the first step of such a route. Confirm with the engine principal variation that the piece arrives. Compare mobility at the start and at the destination.
- Proves: A quiet or even backward move starts turning an idle piece into an active one. The contrast move improves an already good piece while the worst one stays out of play.
- Checkable with: needs engine line
- Examples: D7sbbap9lIc#44, MMELgpZ4CeQ#12, bXAHcPB2hEk#27

## Centralizing / activating an idle piece — 22
- Detect: Compare the moved piece's pseudo-legal move count, attacked central squares (d4/e4/d5/e5 and the ring around them), and enemy-half squares at its old and new square. Do the same for the contrast square. Flag pieces whose mobility or attack count was near zero, such as a bishop still on its home square or a piece on the rim. Measure the gain in the side's total non-pawn mobility.
- Proves: The chosen square makes the piece control more squares and central space, which brings a dormant piece into play. The contrast leaves it on the rim or the back rank, or sends it to a dead-end square.
- Checkable with: chess.js only
- Examples: RehhbTF00qQ#18, WM0vlYWi33I#4, kbQl_tsSo8w#26

## Rook activity: open file, 7th rank, behind passer — 19
- Detect: Classify each rook's file as open (no pawns), half-open (no own pawns), or closed. Flag a rook on its 7th rank, on an advanced rank, or lifted to the 3rd or 6th rank. Flag a rook behind its own passed pawn. Flag a rook still in its corner and unconnected. Compare the rook's mobility and the enemy units it attacks before and after the move, including castling that connects rooks. Flag the refusal to trade the better rook.
- Proves: The move puts the rook on an open line or active rank with targets. The contrast leaves it on a closed file or its home square, or trades it off when it was the superior rook.
- Checkable with: chess.js only
- Examples: 2jXSWOTKx8M#37, G1UdMY89U1k#65, kWk-UW7GdnY#22

## Supporting a key point / coordination — 18
- Detect: Identify a key own unit: a central pawn or an outpost piece that is attacked or needed. Count its defenders against its attackers before and after the move. Flag the move when defenders become at least equal to attackers and the moved piece's own lines stay open. Also detect rooks becoming connected, with an empty back rank between them. Detect a blockading piece keeping its square. Flag a contrast move that drops a defender.
- Proves: The move holds the important point, such as the centre pawn, the outpost knight, or the blockade, so the plan stands. The contrast leaves it underdefended and lets it fall.
- Checkable with: chess.js only
- Examples: CQFSXmfxMV8#49, OwrIaWwPJvM#1, WSEAjQgHpYs#75

## Self-obstruction vs clearance — 17
- Detect: For every other own piece, compute its destination set and its shortest routes to target squares. Check whether the move occupies a square on another own piece's ray or route, on its retreat square, or in front of an own pawn lever. Check whether it vacates such a square instead. Measure the change in the mobility of the affected friendly piece.
- Proves: A good move frees a line or square for a second piece. A bad move blocks a friendly bishop, rook, retreat square, or pawn break, which lowers the army's total activity.
- Checkable with: chess.js only
- Examples: 3Qw4AL8RDOw#21, 6si_sctYAS0#11, RSZfxqk9wNc#3

## Adding attackers to the enemy king zone — 16
- Detect: Define the king zone as the king's square, its adjacent squares, and its pawn-shield squares. Count own pieces attacking zone squares, including through own-piece x-rays (batteries), before and after the move and along the engine line. Detect rook lifts to the 3rd or 6th rank that can swing to the g/h-file. Detect queen switches to the h-file or long diagonal. Detect a vacated square that lets another piece join. Check that the engine evaluation rises only after the extra attacker arrives.
- Proves: The move brings the missing force to the attack. A premature sacrifice or check without it fails, and the contrast leaves reserves away from the king.
- Checkable with: needs engine line
- Examples: RehhbTF00qQ#27, WSEAjQgHpYs#29, VOQ7DlsATuc#21

## Multi-task / harmonious square choice — 14
- Detect: For each candidate square of the same piece, count its distinct roles. Roles are: attacked or undefended own units it defends; enemy targets it attacks; key squares it controls (a break square, a landing square for another piece); and in endgames, a rank or file that cuts off the enemy king. Subtract any loss of friendly mobility and any exposure to tempo kicks. Compare the best-scoring candidate with the contrast square.
- Proves: One move does several jobs while staying out of the way of the other pieces. The contrast does only one job or obstructs.
- Checkable with: chess.js only
- Examples: lryqtSMy4pY#49, NQQnQ9X9dL8#10, k9lpwbZ1Cyw#8

## Tied defender / piece chained to a pawn — 10
- Detect: For a target unit T, list its defenders. Mark piece P as tied when it is T's only defender, or when T would hang if P left the line. Test each move of P: tied is confirmed if the static exchange on T turns negative or a mate pattern appears. Also flag pieces whose only role is defending one pawn, and check whether a pawn or the king could take over that defence.
- Proves: An idle-looking piece is actually holding something, so moving it loses material. Freeing a chained piece by handing its defensive job to a pawn or king gains activity. Pressure that ties enemy pieces is shown by what each enemy move would lose.
- Checkable with: chess.js only
- Examples: FRuDd_oXz4#18, 0npOMfkAlVU#10, kO4qTTR0B7o#16

## Battery and latent x-ray — 8
- Detect: Detect two own sliders aligned in the same direction, with only friendly units or one enemy unit between them, pointing at an enemy piece or the king zone. Detect a slider whose ray is blocked by exactly one pawn and has a valuable target behind it. Check that the slider is safe, meaning defended and not kickable. Compare the result before and after the move.
- Proves: The move creates doubled pressure, or keeps a quiet piece that will hit hard once the blocker moves. Trading or relocating that piece wastes its potential.
- Checkable with: chess.js only
- Examples: 25w0mYsx_Lk#45, XvyJvuj8NdM#59, rqPeGKVPbA#54

## Permanent central knight outpost vs restricted bishop — 5
- Detect: The knight stands on ranks 4-6 (from its own side), on files c-f. No enemy pawn on an adjacent file is behind it, so no pawn can ever attack the square. Ideally it is pawn-supported or blockades a passer. Compare the knight's attacked-square count with the mobility of the opposing bishop.
- Proves: A knight that can never be dislodged dominates a pawn-limited bishop. Creating, occupying, or keeping the outpost holds the edge. Trading the knight off, or allowing a pawn kick, throws it away.
- Checkable with: chess.js only
- Examples: H0Fln-ujA3w#52, JEMVGw2WdCE#44, G_V3C8LQ_ik#62

## Recapture choice by resulting activity — 4
- Detect: When several captures land on the same square, apply each one. Compare the summed own-piece mobility, the recapturer's distance to the centre, and lines newly opened for the queen, rooks, and bishops. Record pawn-structure changes separately.
- Proves: The chosen recapture centralizes a piece or opens lines, even if the textbook recapture gives a tidier pawn structure.
- Checkable with: chess.js only
- Examples: 0WPNVHZmYE8#1, 11hlPJYNX_s#53, 6nEI2p3ftgk#31

## Material for activity — 3
- Detect: The candidate move gives up a pawn or two, or allows a queen trade. Compare total own-piece mobility and the number of active pieces at the end of the engine line against the material-keeping alternative. Check that the evaluation favours the sacrifice. A sacrifice after which mobility falls is unsound.
- Proves: The open lines and active pieces outweigh the material. Grabbing or keeping the pawn leaves the pieces passive.
- Checkable with: needs engine line
- Examples: WwRujiYpgq0#23, YXz0xSbhY70#23, YFoByIzKGUk#25

## Unsupported advance is harmless — 2
- Detect: Take the sector of files where a pawn push or piece move happens. Count the attacking side's pieces that attack squares in that sector, against the defending side's count. Flag the advance as harmless when no supporting pieces are present. Similarly, a rook aimed at a target that is solidly defended, with no way to add attackers, has low effectiveness.
- Proves: The opponent's push carries no threat because nothing backs it up, so reacting to it wastes time.
- Checkable with: chess.js only
- Examples: 3knyQ8z7lrQ#27, Y5bZoD6TM0#38

## Build notes
A material/mate/king-castling/bishop-pair comparison of two engine lines sees only material and mate results, castling status and whether the bishop pair survives. Partly visible: in 'Trade by activity' only the bishop-pair case is covered, and in 'Material for activity' the material drop is seen but the compensation is not. Everything else is invisible. Simplest detectors (all chess.js on the position after the candidate and contrast moves, or at the end of the principal variation):
1. Bishop scope: per bishop, the sum of ray lengths until the first blocker, plus the count of own pawns on its colour. Report the delta.
2. Restriction/stranded: per enemy piece, the count of legal moves to squares not attacked by a lower-value unit (or defended if attacked). Report the delta, and flag counts of 0-1.
3. Trade by activity: before a capture, score each traded piece as mobility plus enemy-half attacks. Flag when we give up our maximum-scoring piece or remove their minimum-scoring one.
4. Tempo kick: after the move, play each opponent reply. Flag a reply where a pawn or lower-value piece newly attacks the moved piece and the engine line then moves that piece again.
5. Weak-target pressure: attackers minus defenders on enemy pawns that are isolated, backward, or blocked, plus pin detection (ray contains enemy piece then higher-value piece).
6. Reroute: BFS of up to 3 moves for the lowest-mobility own minor to a pawn-safe square in the enemy half. Check that the principal-variation moves follow the route.
7. Centralization/idle: the mobility delta of the moved piece plus central squares attacked.
8. Rook: file type (open, half-open, closed) plus a 7th-rank flag plus mobility.
9. Support: attackers versus defenders on the key own unit before and after the move.
10. Self-obstruction: the summed mobility of the other own pieces before and after the move. A negative delta means self-block, a positive one means clearance.
11. King zone: the count of own pieces attacking the king's ring and shield squares (x-ray included) along the principal variation.
12. Multi-task: count defended own units, attacked enemy units and controlled key squares for each candidate square.
13. Tied defender: for each defender that is the only one, make a null move of it and re-run the static exchange or mate check on its charge.
14. Battery/x-ray: a ray scan through one blocker for an aligned own slider or a target.
15. Outpost: no enemy pawn on adjacent files behind the square, on rank 4-6.
16. Recapture: the total-mobility delta for each legal capture on the same square.
17. Material for activity: a material delta combined with a total-mobility delta at the end of the principal variation, with the sign of the engine evaluation.
18. Unsupported advance: a per-file-sector count of attackers for each side.
Top priority, given the counts and simplicity: a generic per-piece mobility/safe-mobility diff, which alone powers detectors 1, 2, 7, 10 and 16, plus a lower-value-attacker kick test and an attackers-versus-defenders counter.