# Cause computer spec — tactic
4089 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Fork / double attack (incl. forcing move into fork) — 65
- Detect: After the candidate move, the moved piece (knight, queen, bishop, rook or pawn) attacks at least two enemy units. A unit counts as a target if it is the king, is worth more than the attacker, or has zero defenders. Enumerate every legal reply and confirm that none both removes or protects all targets and avoids loss. Variant: a check or capture first forces a reply with few legal options, and the fork lands on the next move. Reverse case: list the opponent's moves to squares that would attack two of our targets, and flag candidates that allow such a square or fail to cover it. A fork square guarded by the king or another piece is not a threat.
- Proves: Material is won because one reply cannot save every target. The contrast move creates only a single threat, or puts our pieces on a forkable pattern and leaves the fork square open.
- Checkable with: chess.js only
- Examples: 5EzQZ6y0shc#62, 9Iu56-1zzfI#11, bFLEuc7G7YA#44

## Pin / skewer (create, exploit, break) — 47
- Detect: Cast a ray from each slider (B, R, Q) through exactly one enemy unit to a second enemy unit with nothing between them. Pin: the front unit is worth less than the rear one, or the rear one is the king. Skewer: the front unit is worth more. Exploiting a pin means adding attackers to the pinned unit, or attacking it with a pawn, until attackers outnumber its usable defenders. A pinned unit's defensive duties are illusory. Breaking a pin means moving the rear unit off the line, interposing, adding a defender, or kicking the pinner with a pawn. Re-test pins after every capture.
- Proves: The pinned unit cannot move or defend, so it or the piece behind it is lost. A contrast move that counts the pinned unit as a defender, or steps onto a pinnable line, loses material. A correct unpin saves it.
- Checkable with: chess.js only
- Examples: 898k4qkY0vg#41, J4WzTSR3hmo#12, Qe6L7y3bdjM#20

## Loose / underdefended piece hit — 36
- Detect: For every non-king piece, count attackers and defenders with attackers(square, color) and record the lowest attacker value. Loose means 0 defenders. Underdefended means attackers outnumber defenders, or the piece is attacked by a lower-value unit. Flag a candidate that attacks or captures such an enemy piece, especially with a second threat or with tempo. Also flag a candidate after which one of our own pieces becomes loose.
- Proves: An undefended target gets won by capture or by the next double attack. The contrast move ignores it or leaves our own piece loose.
- Checkable with: chess.js only
- Examples: 24yObE8SLzY#35, B7r1bgPEyIQ#89, R2skmBe07aQ#12

## Intermediate move (zwischenzug) / forcing move first — 35
- Detect: In a capture sequence, at the point where a recapture is expected, list the side-to-move's checks, captures and attacks on the queen. Play two orders: the immediate recapture or plan, and the forcing insertion followed by the recapture or plan. Compare material at the end of each line. The insertion counts if it changes the final balance, or if the direct order lets the opponent insert his own check or capture first.
- Proves: The forcing insertion gains a tempo or material because it must be answered first. The automatic recapture or direct plan either misses that gain or gets punished by the opponent's own in-between move.
- Checkable with: needs engine line
- Examples: 55gXMP9N5sM#42, HywK8lbZ2wQ#28, mCzuNeWLYBs#50

## Discovered attack / discovered check / x-ray / battery — 34
- Detect: A friendly slider shares a line with an enemy king or valuable piece, and exactly one friendly unit blocks the line. Moving the blocker uncovers the attack, and the blocker makes its own threat at the same time. If both pieces give check, it is a double check. X-ray: a slider's ray passes through one unit to a valuable target, so it becomes live when the front unit leaves or is captured. Battery: queen and bishop on one diagonal, or queen and rook on one file or rank. The discovery is invalid if the target can capture the piece that delivers the threat, or if the revealed line hits nothing.
- Proves: Two threats arrive in one move, so material or mate follows. It also proves a feared discovery is harmless, or that a seemingly free capture loses to a hidden x-ray recapture.
- Checkable with: chess.js only
- Examples: 6uFhzy3VnXA#11, OE2pJpVVzYw#30, l6IwRWbovRU#22

## Mating attack: sacrifice, back rank, mating net — 34
- Detect: The enemy king has few flight squares. Typical cases: a back rank with no luft and heavy pieces able to enter, a cornered king, or a castled king with thin cover. The candidate either gives material next to the king (Bxh7+, Bxf7+, Bxh2+, exchange sacrifice on c3, piece en prise) or quietly brings the queen to a square next to the king. Afterwards a mate-in-1 threat exists, or the engine line ends in mate or decisive material. Negative case: a check that looks mating but can be blocked, or one that allows a counter-check.
- Proves: King safety outweighs the material given, because the king cannot escape or be defended in time. A slower or materialistic move lets the defence consolidate, or the contrast check lets the king run.
- Checkable with: needs engine line
- Examples: Am8glebGwQ#22, BGTBTghFQDI#23, KwU9YZOZkQU#63

## Remove / deflect / overload / interfere with defender — 33
- Detect: A target T (a piece, a mate square or a promotion square) has exactly one defender D. D may also guard a second target. The candidate move does one of these: captures D, attacks D (for example with a pawn), offers a decoy D must take, or interposes on the line D-T. After the move, re-count on T: attackers now outnumber defenders, or mate on T becomes legal.
- Proves: T falls because its only guard is gone, busy elsewhere, or cut off. Attacking T directly while D still stands fails.
- Checkable with: chess.js only
- Examples: 1tbpB-Qrqds#57, 9m3W5m6SkOY#35, nkDlJMpLezk#65

## Trapped piece / queen with no safe square — 31
- Detect: For a piece (enemy or our own), list its legal moves. Run a static exchange (SEE) check on each destination. The piece is trapped if it is attacked now, or can be attacked next move, and every destination loses material or allows a fork or discovery. Also confirm that no freeing or interposing resource exists. Flag candidates that remove the last safe square or attack the caged piece, and contrast moves that send one's own piece deep or into the corner.
- Proves: The piece is lost by force because it cannot escape. A grab or excursion with that piece fails because its retreat is cut off.
- Checkable with: chess.js only
- Examples: 38QzSkFRn4E#56, gyOxMMJWiYg#22, rk_9n_Kj6EE#5

## Contrast move refuted: drops material or ignores counter-threat — 22
- Detect: After the contrast move, run SEE on all our pieces and enumerate the opponent's checks, captures and forks. The flag is raised if a reply nets material within a few plies, or if an existing enemy threat (mate threat, check winning a loose rook, back-rank mate) outweighs the gain of our combination. Also flag a block of check made with a piece that is needed elsewhere.
- Proves: The tempting grab or natural move fails to a concrete forcing reply. The preferred move keeps everything protected, or meets both sides' threats.
- Checkable with: needs engine line
- Examples: LvWVEAyZzxc#12, dqYU2XP72pM#65, r7W4yl6y29c#60

## Counterattack defence / desperado / perpetual — 9
- Detect: Facing a threat or an imminent loss of a piece, the defender plays a capture or move that newly attacks the queen or gives check. A doomed piece may first capture something. Compare the candidate defences by what each one newly attacks and by the net material after both sides' captures. A repeating sequence of checks with no escape counts as a perpetual.
- Proves: The threat is neutralised with tempo, lost material is recovered, or a draw is forced. Passive defence, or recapturing with the other piece, gives no counter-threat.
- Checkable with: needs engine line
- Examples: FRuDd_oXz4#39, _X7t6o3o6JM#86, GdaU7wpOArs#23

## Pawn recapture or push attacks a piece — 3
- Detect: After an exchange or pawn advance, a pawn lands on a square that attacks an enemy minor or major piece. The attacked piece has no safe retreat, or the pawn move creates a second threat.
- Proves: An exchange that seemed to win material loses a piece to the pawn attack.
- Checkable with: chess.js only
- Examples: _X7t6o3o6JM#27, XvyJvuj8NdM#15, U9ZVpNscIGg#3

## Check that secures promotion over a pawn grab — 1
- Detect: A passed pawn is at most 2 ranks from promotion. The candidate is a check that gains a tempo or controls the promotion square. The alternative is capturing a pawn elsewhere. Compare whether the defender can reach the promotion path in each line.
- Proves: After the check, promotion cannot be stopped. After the pawn grab, the defender gets back in time.
- Checkable with: needs engine line
- Examples: 8QxDmN_BMaU#9

## Build notes
A comparison of two engine lines by material, mate, castling and bishop pair only sees outcomes (who ends up ahead or mated). It cannot see the mechanism that explains why. Detectors to add, simplest first:

(1) Loose piece: after the move, for each piece compare attackers(sq) with defenders and with the lowest attacker value. Report enemy pieces newly attacked while loose, and our own pieces newly left loose.

(2) Fork: take the moved piece's attacked squares after the move and filter for the king, higher-value units or loose units. If there are 2 or more, run every legal reply through SEE and confirm one target still falls. For allowed forks, run the same test on each opponent reply.

(3) Pin/skewer/x-ray: for each slider, walk each ray and record the first and second units hit. Classify by side and value. Absolute pins can be cross-checked with chess.js legal moves of the front piece.

(4) Discovered attack: diff the slider attack sets before and after the move. Flag new attacks on the king or valuable pieces from a slider that did not move, combined with a threat from the moved piece.

(5) Trapped piece: for each attacked or attackable piece, count legal destinations with SEE of 0 or better. Zero safe squares means trapped.

(6) Removing or overloading the defender: for a target with exactly one defender D, recount after the move. Flag when D was captured, moved or blocked, or when D defends two targets or a mate square.

(7) Intermezzo: at each recapture point in the PV, check whether the played move was a check or a queen attack instead of the available recapture. Compare material against the line with the plain recapture.

(8) Mate threat after a sacrifice: after the move, apply a null move (flip the side to move) and search for mate-in-1 or mate-in-2. Pair this with the material deficit at that ply to label it a sacrifice. Back rank: the king is on its first rank, all forward squares are occupied by own pawns or attacked, and an enemy heavy piece can reach the rank.

(9) Refuted contrast move: run SEE over our pieces after the move and list opponent forcing replies, then use the PV to show the first ply where material drops.

(10) Counterattack/desperado: when a piece is attacked, list its captures and any new queen attacks or checks, and net the material over both sides' captures. Perpetual: the PV repeats a position with a check on every move.

Material and mate in the end state cover only the verdicts. Each pattern above needs its own per-ply attack-map or ray scan to name the cause.